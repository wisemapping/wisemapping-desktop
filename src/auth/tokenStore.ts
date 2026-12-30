/** The token of the session, in the storage that all the windows of the app share. */
const KEY = 'wisemapping.jwt';

type Listener = (token: string | undefined) => void;
const listeners = new Set<Listener>();
const notify = (token: string | undefined): void => listeners.forEach((listener) => listener(token));

export const tokenStore = {
    get(): string | undefined {
        return localStorage.getItem(KEY) ?? undefined;
    },
    set(token: string): void {
        localStorage.setItem(KEY, token);
        notify(token);
    },
    clear(): void {
        if (localStorage.getItem(KEY) === null) return;
        localStorage.removeItem(KEY);
        notify(undefined);
    },
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

// Signed in, or out, in another window.
window.addEventListener('storage', ({ key, newValue }) => {
    if (key === KEY) notify(newValue ?? undefined);
});
