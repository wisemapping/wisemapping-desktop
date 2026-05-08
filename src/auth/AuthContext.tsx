import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { apiClient } from '../api';
import type { AccountInfo, JwtAuth, NewUser } from '../api';
import { tokenStore } from './tokenStore';
import { track } from '../analytics/analytics';

type Status = 'loading' | 'authenticated' | 'unauthenticated';

const GUEST_KEY = 'wisemapping.guest';

interface AuthState {
    status: Status;
    account: AccountInfo | null;
    sessionExpired: boolean;
    /** True when the user chose "Skip login" — cloud features are disabled but the local store stays usable. */
    isGuest: boolean;
    login(auth: JwtAuth): Promise<void>;
    logout(): Promise<void>;
    register(user: NewUser): Promise<void>;
    acknowledgeSessionExpired(): void;
    enterGuestMode(): void;
    exitGuestMode(): void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<Status>('loading');
    const [account, setAccount] = useState<AccountInfo | null>(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [isGuest, setIsGuest] = useState<boolean>(() => localStorage.getItem(GUEST_KEY) === 'true');

    const enterGuestMode = useCallback(() => {
        localStorage.setItem(GUEST_KEY, 'true');
        setIsGuest(true);
        track('guest_mode_entered');
    }, []);
    const exitGuestMode = useCallback(() => {
        localStorage.removeItem(GUEST_KEY);
        setIsGuest(false);
    }, []);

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
            try {
                await apiClient.login(auth);
            } catch (err) {
                track('login_failure');
                throw err;
            }
            setSessionExpired(false);
            // Logging in promotes the user out of guest mode.
            localStorage.removeItem(GUEST_KEY);
            setIsGuest(false);
            await refresh();
            track('login_success');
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
        track('logout');
    }, []);

    const register = useCallback(async (user: NewUser) => {
        await apiClient.registerNewUser(user);
    }, []);

    return (
        <AuthContext.Provider
            value={{
                status,
                account,
                sessionExpired,
                isGuest,
                login,
                logout,
                register,
                acknowledgeSessionExpired,
                enterGuestMode,
                exitGuestMode,
            }}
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
