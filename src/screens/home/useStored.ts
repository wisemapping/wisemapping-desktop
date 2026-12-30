import { useState } from 'react';

/** A choice that is still there when the page, or the app, opens again. */
export const useStored = <T>(key: string): [T | undefined, (value: T | undefined) => void] => {
    const [value, setValue] = useState<T | undefined>(() => {
        try {
            return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? undefined;
        } catch {
            return undefined;
        }
    });
    const store = (next: T | undefined): void => {
        setValue(next);
        if (next === undefined) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(next));
    };
    return [value, store];
};
