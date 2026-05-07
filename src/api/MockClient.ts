import type Client from '.';
import type {
    AccountInfo,
    BasicMapInfo,
    ForgotPasswordResult,
    ImportMapInfo,
    JwtAuth,
    MapInfo,
    NewUser,
} from './types';
import { tokenStore } from '../auth/tokenStore';

const SAMPLE_XML = `<map name="welcome" version="tango" theme="prism" layout="mindmap">
    <topic central="true" text="Welcome to WiseMapping" id="1" fontStyle=";;#ffffff;;;">
        <topic text="Sample child" id="2" />
        <topic text="Try editing me" id="3" />
    </topic>
</map>`;

const FAKE_LATENCY_MS = 300;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let nextId = 1;

interface MockMap {
    info: MapInfo;
    xml: string;
}

const FAKE_USER: AccountInfo = {
    firstname: 'Mock',
    lastname: 'User',
    email: 'mock@wisemapping.local',
    authenticationType: 'DATABASE',
    isAdmin: false,
};

/**
 * In-memory mock implementation of Client. Useful for offline development
 * (no wise-api running) and as a fixture for component/integration tests.
 *
 * State lives in module-scope so navigating between screens preserves it
 * within a single page lifetime. Restart the page to reset.
 */
export default class MockClient implements Client {
    readonly baseUrl = 'mock://wisemapping';
    private sessionExpiredHandler: (() => void) | null = null;
    private readonly maps: Map<number, MockMap> = new Map();

    constructor() {
        this.seed();
    }

    private seed(): void {
        const id = nextId++;
        this.maps.set(id, {
            info: {
                id,
                title: 'Welcome',
                starred: true,
                labels: [],
                createdBy: FAKE_USER.email,
                creationTime: new Date().toISOString(),
                lastModificationBy: FAKE_USER.email,
                lastModificationTime: new Date().toISOString(),
                description: 'Sample mindmap from MockClient.',
                public: false,
                role: 'owner',
            },
            xml: SAMPLE_XML,
        });
    }

    onSessionExpired(handler: () => void): () => void {
        this.sessionExpiredHandler = handler;
        return () => {
            if (this.sessionExpiredHandler === handler) this.sessionExpiredHandler = null;
        };
    }

    async login(_auth: JwtAuth): Promise<void> {
        await sleep(FAKE_LATENCY_MS);
        tokenStore.set('mock-jwt-token');
    }

    async logout(): Promise<void> {
        await sleep(50);
        tokenStore.clear();
    }

    async registerNewUser(_user: NewUser): Promise<void> {
        await sleep(FAKE_LATENCY_MS);
    }

    async fetchAccountInfo(): Promise<AccountInfo> {
        await sleep(FAKE_LATENCY_MS);
        return { ...FAKE_USER };
    }

    async fetchAllMaps(): Promise<MapInfo[]> {
        await sleep(FAKE_LATENCY_MS);
        return Array.from(this.maps.values())
            .map((m) => ({ ...m.info }))
            .sort((a, b) => b.lastModificationTime.localeCompare(a.lastModificationTime));
    }

    async createMap(model: BasicMapInfo): Promise<number> {
        await sleep(FAKE_LATENCY_MS);
        const id = nextId++;
        const now = new Date().toISOString();
        this.maps.set(id, {
            info: {
                id,
                title: model.title,
                starred: false,
                labels: [],
                createdBy: FAKE_USER.email,
                creationTime: now,
                lastModificationBy: FAKE_USER.email,
                lastModificationTime: now,
                description: model.description ?? '',
                public: false,
                role: 'owner',
            },
            xml: SAMPLE_XML.replace('Welcome to WiseMapping', model.title),
        });
        return id;
    }

    async deleteMap(id: number): Promise<void> {
        await sleep(FAKE_LATENCY_MS);
        this.maps.delete(id);
    }

    async renameMap(id: number, basic: BasicMapInfo): Promise<void> {
        await sleep(FAKE_LATENCY_MS);
        const m = this.maps.get(id);
        if (!m) throw new Error('Map not found');
        m.info.title = basic.title;
        m.info.description = basic.description ?? '';
        m.info.lastModificationTime = new Date().toISOString();
    }

    async importMap(model: ImportMapInfo): Promise<number> {
        await sleep(FAKE_LATENCY_MS);
        const id = nextId++;
        const now = new Date().toISOString();
        this.maps.set(id, {
            info: {
                id,
                title: model.title,
                starred: false,
                labels: [],
                createdBy: FAKE_USER.email,
                creationTime: now,
                lastModificationBy: FAKE_USER.email,
                lastModificationTime: now,
                description: model.description ?? '',
                public: false,
                role: 'owner',
            },
            xml: typeof model.content === 'string' ? model.content : SAMPLE_XML,
        });
        return id;
    }

    async loadMapXml(id: number): Promise<string> {
        await sleep(FAKE_LATENCY_MS);
        const m = this.maps.get(id);
        if (!m) throw new Error(`Map ${id} not found`);
        return m.xml;
    }

    async saveMapXml(id: number, xml: string): Promise<void> {
        await sleep(50);
        const m = this.maps.get(id);
        if (!m) throw new Error(`Map ${id} not found`);
        m.xml = xml;
        m.info.lastModificationTime = new Date().toISOString();
        // Pull the central topic text out of the XML to keep the home-list title in sync.
        const match = xml.match(/<topic[^>]*central="true"[^>]*text="([^"]*)"/);
        if (match) m.info.title = match[1];
    }

    async updateStarred(id: number, starred: boolean): Promise<void> {
        await sleep(FAKE_LATENCY_MS);
        const m = this.maps.get(id);
        if (m) m.info.starred = starred;
    }

    async resetPassword(_email: string): Promise<ForgotPasswordResult> {
        await sleep(FAKE_LATENCY_MS);
        return { action: 'EMAIL_SENT' };
    }
}
