import { version as current } from '../../package.json';
import { platformKind } from '../platform/env';

const RELEASE_URL = 'https://www.wisemapping.com/api/desktop-release';
export const DOWNLOAD_URL = 'https://www.wisemapping.com/desktop';

/** For as long as the window is open: each page of the app is another load. */
const KEY = 'wisemapping.new-version';
const LONGEST_WAIT_MS = 10_000;

const numbersOf = (version: unknown): number[] | undefined =>
    typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : undefined;

/** Whether `other` is after `version`. Anything that is not a published version (1.2.3) is not. */
export const isNewer = (other: unknown, version: string): boolean => {
    const theirs = numbersOf(other);
    // The one of a prerelease (1.2.3-1) comes before its version, but nobody is asked to leave it.
    const ours = numbersOf(version.replace(/-.*$/, ''));
    if (!theirs || !ours) return false;
    const different = theirs.findIndex((number, index) => number !== ours[index]);
    return different >= 0 && theirs[different]! > ours[different]!;
};

/**
 * The version to download, once each time that the app starts. Null when there is none, it can not be
 * known, or the user left it for later. It only asks for a file: nothing of the user is sent.
 */
export const findNewVersion = async (): Promise<string | null> => {
    // The stores update the ones of the phones.
    if (platformKind() === 'mobile') return null;
    const known = sessionStorage.getItem(KEY);
    if (known !== null) return known || null;
    try {
        const response = await fetch(RELEASE_URL, { cache: 'no-store', signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
        if (!response.ok) return null;
        const { version } = (await response.json()) as { version?: unknown };
        const found = isNewer(version, current) ? String(version) : '';
        sessionStorage.setItem(KEY, found);
        return found || null;
    } catch {
        // No connection. It is asked again in the next page.
        return null;
    }
};

/** Until the app is opened again. */
export const leaveForLater = (): void => sessionStorage.setItem(KEY, '');
