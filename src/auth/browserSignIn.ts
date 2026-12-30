/**
 * Creating an account, and signing in with Google, Facebook or the provider of a company, which do
 * not allow it inside an app. The browser does it, in the web app, that then gives the session back to this one with a link
 * (`wisemapping://signin`). Another app could take that link, so what it carries is encrypted for a
 * key that only this app has. The other side is `app-login` of the web app.
 */
import { WEB_URL } from '../platform/env';

const KEY = 'wisemapping.signin';
const MINUTE_MS = 60 * 1000;
/** An account made with an email address can not sign in before the link that is sent to it is opened. */
const VALID_MS = { signIn: 15 * MINUTE_MS, signUp: 24 * 60 * MINUTE_MS };
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const PUBLIC_KEY_BYTES = 65;
const IV_BYTES = 12;

type Pending = { state: string; privateKey: JsonWebKey; expires: number };

const toBase64Url = (bytes: ArrayBuffer | Uint8Array): string =>
    btoa(String.fromCharCode(...new Uint8Array(bytes)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
    Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

/** The page to open in the browser. Both end in the one that gives the session back. */
export const startBrowserSignIn = async (from: keyof typeof VALID_MS = 'signIn'): Promise<string> => {
    const keys = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
    const pending: Pending = {
        state: toBase64Url(crypto.getRandomValues(new Uint8Array(16))),
        privateKey: await crypto.subtle.exportKey('jwk', keys.privateKey),
        expires: Date.now() + VALID_MS[from],
    };
    // The system may close the app while the browser is in front.
    localStorage.setItem(KEY, JSON.stringify(pending));
    const key = toBase64Url(await crypto.subtle.exportKey('raw', keys.publicKey));
    const page = `/c/app-login?${new URLSearchParams({ state: pending.state, key })}`;
    return from === 'signUp'
        ? `${WEB_URL}/c/registration?${new URLSearchParams({ redirect: page })}`
        : `${WEB_URL}${page}`;
};

const readPending = (): Pending | undefined => {
    const pending = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pending | null;
    return pending && pending.expires > Date.now() ? pending : undefined;
};

export const isSignInLink = (link: string): boolean => /^wisemapping:\/\/signin\/?\?/.test(link);

/**
 * The token that a link brings, or undefined when this app did not ask for it: the system gives the
 * link the app was opened with again each time the page loads, and any page can make one.
 */
export const finishBrowserSignIn = async (link: string): Promise<string | undefined> => {
    const params = new URL(link).searchParams;
    const pending = readPending();
    const state = params.get('state');
    if (!pending || state !== pending.state) return undefined;

    const data = fromBase64Url(params.get('data') ?? '');
    const [theirKey, ownKey] = await Promise.all([
        crypto.subtle.importKey('raw', data.slice(0, PUBLIC_KEY_BYTES), CURVE, false, []),
        crypto.subtle.importKey('jwk', pending.privateKey, CURVE, false, ['deriveKey']),
    ]);
    const secret = await crypto.subtle.deriveKey(
        { name: 'ECDH', public: theirKey },
        ownKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt'],
    );
    const token = await crypto.subtle.decrypt(
        {
            name: 'AES-GCM',
            iv: data.slice(PUBLIC_KEY_BYTES, PUBLIC_KEY_BYTES + IV_BYTES),
            additionalData: new TextEncoder().encode(state),
        },
        secret,
        data.slice(PUBLIC_KEY_BYTES + IV_BYTES),
    );
    // Each one is used once.
    localStorage.removeItem(KEY);
    return new TextDecoder().decode(token);
};
