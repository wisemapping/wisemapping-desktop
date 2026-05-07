import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { apiClient } from '../api/client';
import type { AccountInfo, JwtAuth, NewUser } from '../api/types';
import { tokenStore } from './tokenStore';

type Status = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
    status: Status;
    account: AccountInfo | null;
    sessionExpired: boolean;
    login(auth: JwtAuth): Promise<void>;
    logout(): Promise<void>;
    register(user: NewUser): Promise<void>;
    acknowledgeSessionExpired(): void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<Status>('loading');
    const [account, setAccount] = useState<AccountInfo | null>(null);
    const [sessionExpired, setSessionExpired] = useState(false);

    const refresh = useCallback(async () => {
        if (!tokenStore.get()) {
            setStatus('unauthenticated');
            setAccount(null);
            return;
        }
        try {
            const info = await apiClient.fetchAccountInfo();
            setAccount(info);
            setStatus('authenticated');
        } catch {
            tokenStore.clear();
            setAccount(null);
            setStatus('unauthenticated');
        }
    }, []);

    useEffect(() => {
        refresh();
        const unsubExpired = apiClient.onSessionExpired(() => {
            tokenStore.clear();
            setAccount(null);
            setStatus('unauthenticated');
            setSessionExpired(true);
        });
        const unsubToken = tokenStore.subscribe((token) => {
            if (!token) {
                setAccount(null);
                setStatus('unauthenticated');
            }
        });
        return () => {
            unsubExpired();
            unsubToken();
        };
    }, [refresh]);

    const login = useCallback(
        async (auth: JwtAuth) => {
            await apiClient.login(auth);
            setSessionExpired(false);
            await refresh();
        },
        [refresh],
    );

    const acknowledgeSessionExpired = useCallback(() => {
        setSessionExpired(false);
    }, []);

    const logout = useCallback(async () => {
        await apiClient.logout();
        setAccount(null);
        setStatus('unauthenticated');
    }, []);

    const register = useCallback(async (user: NewUser) => {
        await apiClient.registerNewUser(user);
    }, []);

    return (
        <AuthContext.Provider
            value={{ status, account, sessionExpired, login, logout, register, acknowledgeSessionExpired }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth(): AuthState {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
