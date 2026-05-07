import { PersistenceManager } from '@wisemapping/mindplot';
import type Client from '../api';

interface SaveEvents {
    onSuccess?: () => void;
    onError?: (err: unknown) => void;
}

/**
 * Bridges @wisemapping/editor's PersistenceManager contract to our
 * Client interface. Works with both RestClient (real API) and
 * MockClient (in-memory) — load/save go through `client.loadMapXml` /
 * `client.saveMapXml` instead of a hardcoded URL.
 */
export class MobilePersistenceManager extends PersistenceManager {
    private readonly client: Client;

    constructor(client: Client) {
        super();
        this.client = client;
    }

    async loadMapDom(mapId: string): Promise<Document> {
        const xml = await this.client.loadMapXml(Number(mapId));
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        const parserError = doc.querySelector('parsererror');
        if (parserError) {
            throw new Error(`Failed to parse mindmap XML: ${parserError.textContent}`);
        }
        return doc;
    }

    saveMapXml(
        mapId: string,
        mapDoc: Document,
        _pref: string,
        _saveHistory: boolean,
        events: SaveEvents,
    ): void {
        const xml = new XMLSerializer().serializeToString(mapDoc);
        this.client
            .saveMapXml(Number(mapId), xml)
            .then(() => events?.onSuccess?.())
            .catch((err) => {
                console.error('Failed to save mindmap:', err);
                events?.onError?.(err);
            });
    }

    discardChanges(_mapId: string): void {
        // No-op — changes are committed on save.
    }

    unlockMap(_mapId: string): void {
        // No-op — single-user editing for now.
    }
}
