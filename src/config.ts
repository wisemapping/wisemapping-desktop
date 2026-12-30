import mock from '../../wisemapping-frontend/packages/webapp/config.mock.json';
import { API_URL, USE_MOCK, WEB_URL } from './platform/env';

/** What the API tells about itself (`/api/restful/app/config`), as the web app takes it. */
type ApiConfig = Record<string, unknown> & { apiBaseUrl: string; uiBaseUrl: string; clientType: string };

const KEY = 'wisemapping.config';
/** With no connection the app opens all the same, with its maps of this device. */
const LONGEST_WAIT_MS = 4000;

/** Until the API answers for the first time. */
const DEFAULTS = {
    recaptcha2Enabled: false,
    registrationEnabled: false,
    googleOauth2Url: '',
    googleOauth2Enabled: false,
    facebookOauth2Url: '',
    facebookOauth2Enabled: false,
    localLoginEnabled: true,
    jwtExpirationMin: 10080,
};

/** The API may name itself by another address than the one this app was built for. */
const ours = (config: object): ApiConfig => ({
    ...DEFAULTS,
    ...config,
    apiBaseUrl: API_URL,
    uiBaseUrl: WEB_URL,
    clientType: 'rest',
});

const readStored = (): object | undefined => {
    try {
        const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { api: string; config: object } | null;
        return stored?.api === API_URL ? stored.config : undefined;
    } catch {
        return undefined;
    }
};

const fetchConfig = async (): Promise<object | undefined> => {
    try {
        const response = await fetch(`${API_URL}/api/restful/app/config`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`The API answered ${response.status}`);
        const config = (await response.json()) as object;
        localStorage.setItem(KEY, JSON.stringify({ api: API_URL, config }));
        return config;
    } catch (error) {
        console.warn('The configuration could not be read from the API', error);
        return undefined;
    }
};

const loadConfig = async (): Promise<ApiConfig> => {
    if (USE_MOCK) return mock.config;
    const fetched = fetchConfig();
    // The one of the last time is enough to open at once. The new one is for the next time.
    const stored = readStored();
    if (stored) return ours(stored);
    const inTime = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), LONGEST_WAIT_MS));
    return ours((await Promise.race([fetched, inTime])) ?? {});
};

/** Leaves the configuration where the web app looks for it (its `AppConfig`). */
export const prepareConfig = async (): Promise<void> => {
    Object.assign(window, { BoostrapConfig: { type: 'static', config: await loadConfig() } });
};
