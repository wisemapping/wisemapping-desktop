import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import type Client from '.';
import type {
    AccountInfo,
    BasicMapInfo,
    ErrorInfo,
    ForgotPasswordResult,
    ImportMapInfo,
    JwtAuth,
    LoginErrorInfo,
    MapInfo,
    NewUser,
} from './types';
import { tokenStore } from '../auth/tokenStore';

const DEFAULT_BASE_URL = (import.meta.env.VITE_WISEMAPPING_API_URL ?? 'https://api.wisemapping.com').replace(/\/$/, '');

// Use the Tauri-provided fetch when running inside a Tauri webview (it
// goes through the Rust HTTP client and bypasses browser CORS). Falls
// back to the platform `fetch` when running in a regular browser
// during dev (yarn dev without Tauri).
const httpFetch: typeof fetch = typeof (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ !== 'undefined'
    ? (tauriFetch as unknown as typeof fetch)
    : fetch.bind(globalThis);

export default class RestClient implements Client {
    readonly baseUrl: string;
    private sessionExpiredHandler: (() => void) | null = null;

    constructor(baseUrl: string = DEFAULT_BASE_URL) {
        this.baseUrl = baseUrl;
    }

    onSessionExpired(handler: () => void): () => void {
        this.sessionExpiredHandler = handler;
        return () => {
            if (this.sessionExpiredHandler === handler) this.sessionExpiredHandler = null;
        };
    }

    private async request(
        path: string,
        init: RequestInit & { skipAuthCheck?: boolean } = {},
    ): Promise<Response> {
        const headers = new Headers(init.headers);
        const token = tokenStore.get();
        if (token && !headers.has('Authorization')) {
            headers.set('Authorization', `Bearer ${token}`);
        }

        const response = await httpFetch(`${this.baseUrl}${path}`, { ...init, headers });

        if (!response.ok) {
            const status = response.status;
            const isAuthEndpoint = path.endsWith('/authenticate');
            if (!init.skipAuthCheck && (status === 403 || status === 405 || (status === 401 && !isAuthEndpoint))) {
                this.sessionExpiredHandler?.();
            }
        }

        return response;
    }

    async login(auth: JwtAuth): Promise<void> {
        const response = await this.request('/api/restful/authenticate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(auth),
            skipAuthCheck: true,
        });
        if (!response.ok) {
            throw (await parseError(response)) as LoginErrorInfo;
        }
        const token = await response.text();
        tokenStore.set(token);
    }

    async logout(): Promise<void> {
        try {
            await this.request('/api/restful/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                skipAuthCheck: true,
            });
        } catch {
            // Best-effort; the local token is cleared regardless.
        } finally {
            tokenStore.clear();
        }
    }

    async registerNewUser(user: NewUser): Promise<void> {
        const response = await this.request('/api/restful/users/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(user),
            skipAuthCheck: true,
        });
        if (!response.ok) throw await parseError(response);
    }

    async fetchAccountInfo(): Promise<AccountInfo> {
        const response = await this.request('/api/restful/account');
        if (!response.ok) throw await parseError(response);
        const a = (await response.json()) as Record<string, unknown>;
        return {
            firstname: (a.firstname as string) ?? '',
            lastname: (a.lastname as string) ?? '',
            email: a.email as string,
            authenticationType: a.authenticationType as string | undefined,
            isAdmin: a.isAdmin === true,
        };
    }

    async fetchAllMaps(): Promise<MapInfo[]> {
        const response = await this.request('/api/restful/maps/');
        if (!response.ok) throw await parseError(response);
        const data = ((await response.json()) as { mindmapsInfo?: Record<string, unknown>[] }).mindmapsInfo ?? [];
        return data.map((m) => ({
            id: m.id as number,
            starred: m.starred as boolean,
            title: m.title as string,
            labels: (m.labels as MapInfo['labels']) ?? [],
            createdBy: m.creator as string,
            creationTime: m.creationTime as string,
            lastModificationBy: m.lastModifierUser as string,
            lastModificationTime: m.lastModificationTime as string,
            description: (m.description as string) ?? '',
            public: m['public'] as boolean,
            role: m.role as MapInfo['role'],
        }));
    }

    async createMap(model: BasicMapInfo): Promise<number> {
        const path =
            `/api/restful/maps?title=${encodeURIComponent(model.title)}` +
            `&description=${encodeURIComponent(model.description ?? '')}` +
            `&theme=prism`;
        const response = await this.request(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });
        if (!response.ok) throw await parseError(response);
        return resourceIdFromHeaders(response);
    }

    async deleteMap(id: number): Promise<void> {
        const response = await this.request(`/api/restful/maps/${id}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
        });
        if (!response.ok) throw await parseError(response);
    }

    async renameMap(id: number, basic: BasicMapInfo): Promise<void> {
        const path =
            `/api/restful/maps/${id}/title?title=${encodeURIComponent(basic.title)}` +
            `&description=${encodeURIComponent(basic.description ?? '')}`;
        const response = await this.request(path, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
        });
        if (!response.ok) throw await parseError(response);
    }

    async importMap(model: ImportMapInfo): Promise<number> {
        const path =
            `/api/restful/maps?title=${encodeURIComponent(model.title)}` +
            `&description=${encodeURIComponent(model.description ?? '')}`;
        const response = await this.request(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/xml' },
            body: model.content as BodyInit,
        });
        if (!response.ok) throw await parseError(response);
        return resourceIdFromHeaders(response);
    }

    async loadMapXml(id: number): Promise<string> {
        const response = await this.request(`/api/restful/maps/${id}/document/xml`, {
            headers: { Accept: 'application/xml, text/xml, */*' },
        });
        if (!response.ok) throw await parseError(response);
        return await response.text();
    }

    async saveMapXml(id: number, xml: string): Promise<void> {
        const response = await this.request(`/api/restful/maps/${id}/document/xml`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/xml' },
            body: xml,
        });
        if (!response.ok) throw await parseError(response);
    }

    async resetPassword(email: string): Promise<ForgotPasswordResult> {
        const response = await this.request(
            `/api/restful/users/resetPassword?email=${encodeURIComponent(email)}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                skipAuthCheck: true,
            },
        );
        if (!response.ok) throw await parseError(response);
        const data = (await response.json()) as { action: ForgotPasswordResult['action'] };
        return { action: data.action };
    }

    async updateStarred(id: number, starred: boolean): Promise<void> {
        const response = await this.request(`/api/restful/maps/${id}/starred`, {
            method: 'PUT',
            headers: { 'Content-Type': 'text/plain' },
            body: String(starred),
        });
        if (!response.ok) throw await parseError(response);
    }
}

function resourceIdFromHeaders(response: Response): number {
    const id = response.headers.get('resourceid') ?? response.headers.get('Resourceid');
    return Number.parseInt(String(id), 10);
}

async function parseError(response: Response): Promise<ErrorInfo> {
    try {
        const data = (await response.json()) as { globalErrors?: string[]; fieldErrors?: Record<string, string> };
        return { msg: data.globalErrors?.[0], fields: data.fieldErrors };
    } catch {
        return { msg: `HTTP ${response.status}` };
    }
}
