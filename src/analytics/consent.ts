/**
 * GDPR-style consent state.
 *
 * Three values:
 *   - 'unknown'  → user hasn't seen the banner yet, no tracking
 *   - 'granted'  → user explicitly opted in
 *   - 'denied'   → user explicitly declined
 *
 * Default is 'unknown' (no analytics). The banner stays up until the user
 * picks. Stored in localStorage with the timestamp of the choice so we can
 * re-prompt after policy changes by bumping CONSENT_VERSION.
 */
const KEY = 'wisemapping.analytics.consent';
const CONSENT_VERSION = 1;

export type ConsentValue = 'unknown' | 'granted' | 'denied';

interface ConsentRecord {
    value: 'granted' | 'denied';
    version: number;
    timestamp: number;
}

type Listener = (value: ConsentValue) => void;
const listeners = new Set<Listener>();

function read(): ConsentRecord | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ConsentRecord;
        if (parsed.version !== CONSENT_VERSION) return null;
        return parsed;
    } catch {
        return null;
    }
}

function write(value: 'granted' | 'denied'): void {
    const record: ConsentRecord = { value, version: CONSENT_VERSION, timestamp: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(record));
    listeners.forEach((l) => l(value));
}

export const consent = {
    get(): ConsentValue {
        return read()?.value ?? 'unknown';
    },
    grant(): void {
        write('granted');
    },
    deny(): void {
        write('denied');
    },
    /** Wipe the saved decision so the banner shows again. */
    reset(): void {
        localStorage.removeItem(KEY);
        listeners.forEach((l) => l('unknown'));
    },
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
