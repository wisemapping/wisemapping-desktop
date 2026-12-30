import { useSyncExternalStore } from 'react';

const KEY = 'wisemapping.guest';
const listeners = new Set<() => void>();

/** Whether the user chose to go on without an account, with the maps of this device only. */
export const guest = {
    is: (): boolean => localStorage.getItem(KEY) === 'true',
    set(isGuest: boolean): void {
        if (isGuest) localStorage.setItem(KEY, 'true');
        else localStorage.removeItem(KEY);
        listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

export const useGuest = (): boolean => useSyncExternalStore(guest.subscribe, guest.is);
