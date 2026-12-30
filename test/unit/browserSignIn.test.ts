import { beforeEach, expect, test, vi } from 'vitest';
import { finishBrowserSignIn, isSignInLink, startBrowserSignIn } from '../../src/auth/browserSignIn';

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

/** What the page `app-login` of the web app does. */
const answerLikeTheWebApp = async (address: string, token: string): Promise<string> => {
    const { searchParams } = new URL(address);
    const state = searchParams.get('state')!;
    const theirKey = await crypto.subtle.importKey(
        'raw',
        Buffer.from(searchParams.get('key')!, 'base64url'),
        CURVE,
        false,
        [],
    );
    const own = await crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
    const secret = await crypto.subtle.deriveKey(
        { name: 'ECDH', public: theirKey },
        own.privateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt'],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = new TextEncoder().encode(state);
    const text = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, secret, Buffer.from(token));
    const key = await crypto.subtle.exportKey('raw', own.publicKey);
    const data = Buffer.concat([Buffer.from(key), iv, Buffer.from(text)]).toString('base64url');
    return `wisemapping://signin?${new URLSearchParams({ state, data })}`;
};

beforeEach(() => localStorage.clear());

test('brings the token once', async () => {
    const address = await startBrowserSignIn();
    expect(address).toMatch(/^https:\/\/app\.wisemapping\.com\/c\/app-login\?state=[\w-]{22}&key=[\w-]{87}$/);
    const link = await answerLikeTheWebApp(address, 'the.token');
    expect(isSignInLink(link)).toBe(true);
    expect(await finishBrowserSignIn(link)).toBe('the.token');
    expect(await finishBrowserSignIn(link)).toBeUndefined();
});

test('ignores a link that was not asked for, or that comes late', async () => {
    const link = await answerLikeTheWebApp(await startBrowserSignIn(), 'the.token');
    await startBrowserSignIn();
    expect(await finishBrowserSignIn(link)).toBeUndefined();

    const late = await answerLikeTheWebApp(await startBrowserSignIn(), 'the.token');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16 * 60 * 1000);
    expect(await finishBrowserSignIn(late)).toBeUndefined();
});

test('refuses one that was changed', async () => {
    const link = new URL(await answerLikeTheWebApp(await startBrowserSignIn(), 'the.token'));
    const data = Buffer.from(link.searchParams.get('data')!, 'base64url');
    data[data.length - 1]! ^= 1;
    link.searchParams.set('data', data.toString('base64url'));
    await expect(finishBrowserSignIn(link.href)).rejects.toThrow();
});
