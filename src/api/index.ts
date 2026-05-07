import RestClient from './RestClient';
import MockClient from './MockClient';
import type {
    AccountInfo,
    BasicMapInfo,
    ForgotPasswordResult,
    ImportMapInfo,
    JwtAuth,
    MapInfo,
    NewUser,
} from './types';

export type {
    AccountInfo,
    BasicMapInfo,
    ErrorInfo,
    FieldErrors,
    ForgotPasswordAction,
    ForgotPasswordResult,
    ImportMapInfo,
    JwtAuth,
    Label,
    LoginErrorInfo,
    MapInfo,
    NewUser,
    Role,
} from './types';

/**
 * Transport-agnostic interface for the WiseMapping backend.
 * Mirrors wisemapping-frontend/packages/webapp's Client; mobile call
 * sites can be wired against either RestClient or MockClient without
 * code changes.
 */
export default interface Client {
    /** Endpoint hint used by RESTPersistenceManager. Mock returns 'mock://'. */
    readonly baseUrl: string;

    login(auth: JwtAuth): Promise<void>;
    logout(): Promise<void>;
    registerNewUser(user: NewUser): Promise<void>;
    fetchAccountInfo(): Promise<AccountInfo>;

    fetchAllMaps(): Promise<MapInfo[]>;
    createMap(model: BasicMapInfo): Promise<number>;
    deleteMap(id: number): Promise<void>;
    renameMap(id: number, basic: BasicMapInfo): Promise<void>;
    importMap(model: ImportMapInfo): Promise<number>;
    updateStarred(id: number, starred: boolean): Promise<void>;

    /** Fetch the raw XML document of a single map. */
    loadMapXml(id: number): Promise<string>;
    /** Replace the XML document of a single map. */
    saveMapXml(id: number, xml: string): Promise<void>;

    resetPassword(email: string): Promise<ForgotPasswordResult>;

    /**
     * Subscribe to session-expired events (401/403/405 from the backend).
     * Returns an unsubscribe function.
     */
    onSessionExpired(handler: () => void): () => void;
}

// Real REST backend is the default; set VITE_WISEMAPPING_USE_MOCK=true for the in-memory mock.
const useMock = String(import.meta.env.VITE_WISEMAPPING_USE_MOCK ?? 'false').toLowerCase() === 'true';

function buildClient(): Client {
    if (useMock) {
        // eslint-disable-next-line no-console
        console.warn('[wisemapping] Using MockClient (VITE_WISEMAPPING_USE_MOCK=true)');
        return new MockClient();
    }
    return new RestClient();
}

export const apiClient: Client = buildClient();

export { RestClient, MockClient };
