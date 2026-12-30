import { beforeEach, expect, test } from 'vitest';
import { guest } from '../../src/auth/guest';
import { isSignedIn, signInWithToken } from '../../src/auth/session';
import { tokenStore } from '../../src/auth/tokenStore';

const token = (expiresIn: number): string => {
    const part = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');
    return `${part({ alg: 'HS256' })}.${part({ sub: 'a@example.com', exp: Date.now() / 1000 + expiresIn })}.signature`;
};

beforeEach(() => localStorage.clear());

// The module of the web app would leave it in a cookie, which a WebView does not keep: the sign-in
// with the browser ended in the login page again.
test('the token of the browser is kept where the app reads it', () => {
    guest.set(true);
    const given = token(60);
    signInWithToken(given);
    expect(tokenStore.get()).toBe(given);
    expect(document.cookie).toBe('');
    expect(isSignedIn()).toBe(true);
    expect(guest.is()).toBe(false);
});

test('one that expired is no session', () => {
    signInWithToken(token(-60));
    expect(isSignedIn()).toBe(false);
});
