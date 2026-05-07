/**
 * v1: localStorage-backed token store. Step 2 (Tauri) will swap this for
 * tauri-plugin-stronghold so the JWT lives in the OS keychain instead of
 * web storage. The interface (get/set/clear/subscribe) stays the same.
 */
const KEY = 'wisemapping.jwt';

type Listener = (token: string | null) => void;
const listeners = new Set<Listener>();

export const tokenStore = {
    get(): string | null {
        return localStorage.getItem(KEY);
    },
    set(token: string): void {
        localStorage.setItem(KEY, token);
        listeners.forEach((l) => l(token));
    },
    clear(): void {
        localStorage.removeItem(KEY);
        listeners.forEach((l) => l(null));
    },
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
