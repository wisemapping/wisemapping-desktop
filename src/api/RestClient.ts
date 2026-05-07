import axios, { AxiosInstance, AxiosResponse } from 'axios';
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

export default class RestClient implements Client {
    readonly baseUrl: string;
    private readonly axios: AxiosInstance;
    private sessionExpiredHandler: (() => void) | null = null;

    constructor(baseUrl: string = DEFAULT_BASE_URL) {
        this.baseUrl = baseUrl;
        this.axios = axios.create({ baseURL: baseUrl, maxRedirects: 0 });

        this.axios.interceptors.request.use((config) => {
            const token = tokenStore.get();
            if (token && config.headers) {
                config.headers['Authorization'] = `Bearer ${token}`;
            }
            return config;
        });

        this.axios.interceptors.response.use(
            (r) => r,
            (error) => {
                const status: number = error.response?.status ?? 0;
                const url: string = error.config?.url ?? '';
                if ((status === 401 && !url.endsWith('/authenticate')) || status === 403 || status === 405) {
                    this.sessionExpiredHandler?.();
                }
                return Promise.reject(error);
            },
        );
    }

    onSessionExpired(handler: () => void): () => void {
        this.sessionExpiredHandler = handler;
        return () => {
            if (this.sessionExpiredHandler === handler) this.sessionExpiredHandler = null;
        };
    }

    async login(auth: JwtAuth): Promise<void> {
        try {
            const response = await this.axios.post<string>('/api/restful/authenticate', auth, {
                headers: { 'Content-Type': 'application/json' },
            });
            tokenStore.set(response.data);
        } catch (error) {
            throw parseError(error) as LoginErrorInfo;
        }
    }

    async logout(): Promise<void> {
        try {
            await this.axios.post('/api/restful/logout', null, {
                headers: { 'Content-Type': 'application/json' },
            });
        } catch {
            // Best-effort; the local token is cleared regardless.
        } finally {
            tokenStore.clear();
        }
    }

    async registerNewUser(user: NewUser): Promise<void> {
        try {
            await this.axios.post('/api/restful/users/', user, {
                headers: { 'Content-Type': 'application/json' },
            });
        } catch (error) {
            throw parseError(error);
        }
    }

    async fetchAccountInfo(): Promise<AccountInfo> {
        const r = await this.axios.get('/api/restful/account');
        const a = r.data;
        return {
            firstname: a.firstname ?? '',
            lastname: a.lastname ?? '',
            email: a.email,
            authenticationType: a.authenticationType,
            isAdmin: a.isAdmin === true,
        };
    }

    async fetchAllMaps(): Promise<MapInfo[]> {
        const r = await this.axios.get('/api/restful/maps/');
        const data = r.data?.mindmapsInfo ?? [];
        return data.map((m: Record<string, unknown>) => ({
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
        const url =
            `/api/restful/maps?title=${encodeURIComponent(model.title)}` +
            `&description=${encodeURIComponent(model.description ?? '')}` +
            `&theme=prism`;
        const response = await this.axios.post(url, undefined, {
            headers: { 'Content-Type': 'application/json' },
        });
        return resourceIdFromHeaders(response);
    }

    async deleteMap(id: number): Promise<void> {
        await this.axios.delete(`/api/restful/maps/${id}`, {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    async renameMap(id: number, basic: BasicMapInfo): Promise<void> {
        const url =
            `/api/restful/maps/${id}/title?title=${encodeURIComponent(basic.title)}` +
            `&description=${encodeURIComponent(basic.description ?? '')}`;
        await this.axios.put(url, undefined, { headers: { 'Content-Type': 'application/json' } });
    }

    async importMap(model: ImportMapInfo): Promise<number> {
        const url =
            `/api/restful/maps?title=${encodeURIComponent(model.title)}` +
            `&description=${encodeURIComponent(model.description ?? '')}`;
        const response = await this.axios.post(url, model.content, {
            headers: { 'Content-Type': 'application/xml' },
        });
        return resourceIdFromHeaders(response);
    }

    async resetPassword(email: string): Promise<ForgotPasswordResult> {
        try {
            const response = await this.axios.put(
                `/api/restful/users/resetPassword?email=${encodeURIComponent(email)}`,
                null,
                { headers: { 'Content-Type': 'application/json' } },
            );
            return { action: response.data.action };
        } catch (error) {
            throw parseError(error);
        }
    }

    async loadMapXml(id: number): Promise<string> {
        const response = await this.axios.get(`/api/restful/maps/${id}/document/xml`, {
            headers: { Accept: 'application/xml, text/xml, */*' },
            responseType: 'text',
            transformResponse: (v) => v,
        });
        return String(response.data);
    }

    async saveMapXml(id: number, xml: string): Promise<void> {
        await this.axios.put(`/api/restful/maps/${id}/document/xml`, xml, {
            headers: { 'Content-Type': 'application/xml' },
        });
    }

    async updateStarred(id: number, starred: boolean): Promise<void> {
        await this.axios.put(`/api/restful/maps/${id}/starred`, String(starred), {
            headers: { 'Content-Type': 'text/plain' },
        });
    }
}

function resourceIdFromHeaders(response: AxiosResponse): number {
    const id = response.headers.resourceid ?? response.headers['resourceid'];
    return Number.parseInt(String(id), 10);
}

function parseError(error: unknown): ErrorInfo {
    const e = error as { response?: AxiosResponse<{ globalErrors?: string[]; fieldErrors?: Record<string, string> }> };
    const data = e.response?.data;
    if (data) {
        const msg = data.globalErrors?.[0];
        return { msg, fields: data.fieldErrors };
    }
    return { msg: 'Network error' };
}
