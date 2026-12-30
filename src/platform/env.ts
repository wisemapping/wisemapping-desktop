import { platform } from '@tauri-apps/plugin-os';

const withoutSlash = (url: string): string => url.replace(/\/+$/, '');

/** The REST API. Not the web app, which is on another host and answers 404 to the API's paths. */
export const API_URL = withoutSlash(import.meta.env.VITE_WISEMAPPING_API_URL || 'https://api.wisemapping.com');

/** The web app: the links that are shared, and the pages that open in the browser. */
export const WEB_URL = withoutSlash(import.meta.env.VITE_WISEMAPPING_WEB_URL || 'https://app.wisemapping.com');

export const USE_MOCK = import.meta.env.VITE_WISEMAPPING_USE_MOCK?.toLowerCase() === 'true';

/** Whether it runs in the app, and not in a browser (`yarn dev`, the tests). */
export const IN_APP = '__TAURI_INTERNALS__' in globalThis;

export type PlatformKind = 'desktop' | 'mobile' | 'web';

export const platformKind = (): PlatformKind => {
    if (!IN_APP) return 'web';
    const name = platform();
    return name === 'ios' || name === 'android' ? 'mobile' : 'desktop';
};
