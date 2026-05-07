import { PersistenceManager } from '@wisemapping/mindplot';
import { localMapStore } from './localMapStore';

interface SaveEvents {
    onSuccess?: () => void;
    onError?: (err: unknown) => void;
}

/**
 * PersistenceManager bound to a specific local folder. The mindplot editor
 * passes a string mapId in load/save callbacks; we route those through
 * `localMapStore` against the folder this manager was constructed with.
 */
export class LocalFilePersistenceManager extends PersistenceManager {
    private readonly folderId: string;

    constructor(folderId: string) {
        super();
        this.folderId = folderId;
    }

    async loadMapDom(mapId: string): Promise<Document> {
        const xml = await localMapStore.loadMapXml(this.folderId, mapId);
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        const parserError = doc.querySelector('parsererror');
        if (parserError) {
            throw new Error(`Failed to parse local mindmap XML: ${parserError.textContent}`);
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
        localMapStore
            .saveMapXml(this.folderId, mapId, xml)
            .then(() => events?.onSuccess?.())
            .catch((err) => {
                console.error('Failed to save local mindmap:', err);
                events?.onError?.(err);
            });
    }

    discardChanges(_mapId: string): void {
        // No-op — local saves are immediate.
    }

    unlockMap(_mapId: string): void {
        // No-op — single-user local files.
    }
}
