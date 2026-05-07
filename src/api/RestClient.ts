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
        // Why we set Origin explicitly: @tauri-apps/plugin-http's JS
        // wrapper internally does `new Request(input, init)` to validate
        // the request, which auto-injects the WebView's Origin. The
        // plugin then merges req.headers into ours (only for keys we
        // haven't set), so Headers.delete('Origin') is reverted.
        // Headers.set is also restricted on forbidden names when guard ==
        // "request", but the plugin uses guard "none" via the standalone
        // Headers constructor, so set() works here. Pinning Origin to
        // baseUrl makes wise-api's Spring CORS filter accept the request
        // (the deployed allowlist includes the API host itself).
        headers.set('Origin', this.baseUrl);

        const url = `${this.baseUrl}${path}`;

        let response: Response;
        try {
            response = await httpFetch(url, { ...init, headers });
        } catch (cause) {
            // fetch only throws on network / CORS / programming errors;
            // surface a clearer message than "TypeError: Failed to fetch".
            const detail = (cause as Error)?.message ?? String(cause);
            const err: ErrorInfo = {
                msg: `Could not reach ${this.baseUrl} — ${detail}. ` +
                    `If you're running in a regular browser the request is blocked by CORS; ` +
                    `start the app with \`yarn tauri:dev\` so requests go through Rust.`,
            };
            throw err;
        }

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
    const status = response.status;

    // Wise-api returns JSON on validation errors. Fall back to text bodies
    // (Spring's default error response) and finally to a status-coded
    // friendly message.
    let body = '';
    let json: { globalErrors?: string[]; fieldErrors?: Record<string, string>; message?: string; error?: string } | undefined;
    try {
        body = await response.text();
        if (body) json = JSON.parse(body);
    } catch {
        // body is plain text or empty — keep the raw text in `body`.
    }

    const apiMsg =
        json?.globalErrors?.[0] ??
        json?.message ??
        json?.error ??
        (body && !json ? truncate(body, 200) : undefined);

    const friendly = friendlyStatus(status, response.url);
    const msg = apiMsg ? `${friendly} — ${apiMsg}` : friendly;

    return { msg, fields: json?.fieldErrors };
}

function friendlyStatus(status: number, url?: string): string {
    const path = url ? safeUrlPath(url) : undefined;
    const where = path ? ` (${path})` : '';
    switch (status) {
        case 0:
            return `Network error${where} — could not reach the server.`;
        case 400:
            return `Bad request${where}.`;
        case 401:
            return 'Invalid email or password.';
        case 403:
            return `Access denied${where} — your account may not have permission, or the API rejected the client.`;
        case 404:
            return `Not found${where}.`;
        case 408:
            return 'Request timed out.';
        case 409:
            return 'Conflict — the resource was modified by someone else.';
        case 429:
            return 'Too many requests — slow down and try again.';
        case 500:
            return 'Server error (500). The backend logged the failure.';
        case 502:
        case 503:
        case 504:
            return `Backend unavailable (${status}). Try again in a moment.`;
        default:
            if (status >= 500) return `Server error (${status}).`;
            if (status >= 400) return `Request failed (${status})${where}.`;
            return `Unexpected response (${status}).`;
    }
}

function safeUrlPath(url: string): string {
    try {
        return new URL(url).pathname;
    } catch {
        return url;
    }
}

function truncate(s: string, n: number): string {
    return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
