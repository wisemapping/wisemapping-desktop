import { useSyncExternalStore } from 'react';

const subscribe = (listener: () => void): (() => void) => {
    window.addEventListener('online', listener);
    window.addEventListener('offline', listener);
    return () => {
        window.removeEventListener('online', listener);
        window.removeEventListener('offline', listener);
    };
};

/** False when the system knows that there is no network. True says little: the API may not answer. */
export const useOnline = (): boolean => useSyncExternalStore(subscribe, () => navigator.onLine);
