import AppConfig from '@webapp/classes/app-config';
import JwtTokenConfig from '@webapp/classes/jwt-token-config';
import queryClient from '@webapp/queryClient';
import { track } from '../analytics/analytics';
import { USE_MOCK } from '../platform/env';
import { guest } from './guest';
import { tokenStore } from './tokenStore';

const MOCK_SESSION = 'wisemapping.mock-session';

/**
 * Whether there is a session to work with. The API is not asked: with no connection the user is
 * still signed in, and an answer that the session is over shows the dialog of the web app.
 */
export const isSignedIn = (): boolean => {
    if (USE_MOCK) return localStorage.getItem(MOCK_SESSION) === 'true';
    const token = tokenStore.get();
    return token !== undefined && !JwtTokenConfig.isTokenExpired(token);
};

const signedIn = (): void => {
    if (USE_MOCK) localStorage.setItem(MOCK_SESSION, 'true');
    guest.set(false);
    // From another account, or from the guest.
    queryClient.clear();
    track('login_success');
};

export const signIn = async (email: string, password: string): Promise<void> => {
    try {
        await AppConfig.getClient().login({ email, password });
    } catch (error) {
        track('login_failure');
        throw error;
    }
    signedIn();
};

export const signInWithToken = (token: string): void => {
    JwtTokenConfig.storeToken(token);
    signedIn();
};

/** Forgets what was read with the session: the login page is where every sign-out ends. */
export const endSession = (): void => {
    if (USE_MOCK) localStorage.removeItem(MOCK_SESSION);
    tokenStore.clear();
    queryClient.clear();
};
