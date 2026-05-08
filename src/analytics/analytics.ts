/**
 * Google Analytics 4 wrapper with GDPR-aware Consent Mode v2.
 *
 * Behavior:
 *   - No tracking until the user explicitly grants consent. Default
 *     consent state is "denied" for all storage categories
 *     (Consent Mode v2). When the user grants, we update consent and
 *     load gtag.js.
 *   - Honors `navigator.doNotTrack === '1'` — never loads at all.
 *   - Honors the env-var `VITE_GA_MEASUREMENT_ID`. If empty / absent,
 *     analytics is disabled completely (useful in dev / mock).
 *   - Skips entirely in mock mode (`VITE_WISEMAPPING_USE_MOCK=true`).
 *   - Tags every event with `app_platform` = desktop / mobile / web,
 *     resolved from `@tauri-apps/plugin-os` when running inside a
 *     Tauri shell, or 'web' otherwise.
 *   - **Never** sends user-identifying content. Map IDs are not sent.
 *     Map titles are not sent. Email is not sent. Only structural
 *     events (`mindmap_create_local`, `login_success`, ...) and
 *     anonymous parameters (`is_guest`, `app_version`).
 */
import { consent } from './consent';

declare global {
    interface Window {
        dataLayer: unknown[];
        gtag: (...args: unknown[]) => void;
    }
}

// Default to the production GA4 property used by app.wisemapping.com
// (visible at https://api.wisemapping.com/api/restful/app/config).
// Override with VITE_GA_MEASUREMENT_ID at build time to point at a
// different account, or set it to an empty string to disable.
const DEFAULT_MEASUREMENT_ID = 'G-RSDEJH16YM';
const ENV_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;
const MEASUREMENT_ID =
    ENV_MEASUREMENT_ID === '' ? '' : (ENV_MEASUREMENT_ID ?? DEFAULT_MEASUREMENT_ID);
const USE_MOCK = String(import.meta.env.VITE_WISEMAPPING_USE_MOCK ?? '').toLowerCase() === 'true';
const APP_VERSION = '0.1.0'; // keep in sync with package.json

let initialized = false;
let scriptLoaded = false;
let platformTag: 'desktop' | 'mobile' | 'web' = 'web';

function dnt(): boolean {
    const v = navigator.doNotTrack;
    return v === '1' || v === 'yes';
}

/**
 * Analytics is wired ONLY in distribution builds (`yarn tauri:build`,
 * `yarn build`). Dev builds (`yarn dev`, `yarn tauri:dev`) never load
 * gtag.js, never show the consent banner, never queue events. This
 * keeps the production GA property clean and means devs can
 * iterate without polluting it with synthetic traffic.
 *
 * Also gated by:
 *   - VITE_GA_MEASUREMENT_ID being non-empty (default: production ID).
 *   - VITE_WISEMAPPING_USE_MOCK being false (mock builds skip too).
 *   - navigator.doNotTrack === '1'.
 */
export function isAnalyticsAvailable(): boolean {
    return Boolean(MEASUREMENT_ID) && import.meta.env.PROD && !USE_MOCK && !dnt();
}

function isAvailable(): boolean {
    return isAnalyticsAvailable();
}

async function detectPlatform(): Promise<'desktop' | 'mobile' | 'web'> {
    const inTauri = typeof (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ !== 'undefined';
    if (!inTauri) return 'web';
    try {
        const { platform } = await import('@tauri-apps/plugin-os');
        const p = platform();
        return p === 'ios' || p === 'android' ? 'mobile' : 'desktop';
    } catch {
        return 'desktop';
    }
}

function ensureGtagBootstrap(): void {
    if (window.dataLayer && typeof window.gtag === 'function') return;
    window.dataLayer = window.dataLayer ?? [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.gtag = function gtag(...args: unknown[]) { window.dataLayer.push(args as any); };
}

function loadGtagScript(): void {
    if (scriptLoaded) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
    document.head.appendChild(script);
    scriptLoaded = true;
}

function configureGa(platform: 'desktop' | 'mobile' | 'web'): void {
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
        anonymize_ip: true,
        send_page_view: false, // we send our own with no PII
        app_platform: platform,
        app_version: APP_VERSION,
    });
    window.gtag('set', 'user_properties', {
        app_platform: platform,
        app_version: APP_VERSION,
    });
}

/**
 * Initialize analytics. Safe to call multiple times — only loads gtag.js
 * once, and only if consent is granted, DNT is off, and the env var is
 * configured.
 */
export async function initAnalytics(): Promise<void> {
    if (initialized) return;
    if (!isAvailable()) return;

    ensureGtagBootstrap();

    // Consent Mode v2 default — everything denied until explicit opt-in.
    window.gtag('consent', 'default', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        functionality_storage: 'denied',
        personalization_storage: 'denied',
        security_storage: 'granted', // strictly necessary, allowed by default
    });

    // React to consent changes. If consent is already granted, update + load.
    const apply = async (state: 'granted' | 'denied') => {
        window.gtag('consent', 'update', {
            analytics_storage: state,
        });
        if (state === 'granted' && !scriptLoaded) {
            loadGtagScript();
            platformTag = await detectPlatform();
            configureGa(platformTag);
        }
    };

    consent.subscribe((v) => {
        if (v === 'granted' || v === 'denied') void apply(v);
    });
    if (consent.get() === 'granted') {
        await apply('granted');
    }

    initialized = true;
}

/**
 * Send a custom event. Safe to call before init / without consent — it's
 * a no-op. **Do not pass PII** (no email, no map title, no map XML, no IDs
 * that round-trip to a person). Allowed parameter shapes:
 *   - boolean / number / short enum string
 *   - never user content
 */
export function track(event: string, params: Record<string, string | number | boolean> = {}): void {
    if (!isAvailable()) return;
    if (consent.get() !== 'granted') return;
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', event, {
        ...params,
        app_platform: platformTag,
    });
}

/** Page-view event with the active "screen" name only (no URL, no params). */
export function trackPageView(screen: 'login' | 'home' | 'editor' | 'guest_home'): void {
    track('screen_view', { screen_name: screen });
}
