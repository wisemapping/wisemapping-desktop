import { PersistenceManager, type SaveEvents } from '@wisemapping/mindplot';
import { localMapStore } from './localMapStore';
import { parseLocalId, type LocalMapRef } from './mapRef';

const refOf = (id: string): LocalMapRef => {
    const ref = parseLocalId(id);
    if (!ref) throw new Error(`Not a map of this device: ${id}`);
    return ref;
};

export const parseMap = (xml: string): Document => {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const problem = doc.querySelector('parsererror');
    if (problem) throw new Error(`The file of the map is damaged: ${problem.textContent}`);
    return doc;
};

/** Saves the map of the editor in its file. */
export class LocalFilePersistenceManager extends PersistenceManager {
    private writing = 0;

    /** @param failure What to tell the user when a file could not be written. */
    constructor(private readonly failure: () => string) {
        super();
    }

    async loadMapDom(mapId: string): Promise<Document> {
        return parseMap(await localMapStore.load(refOf(mapId)));
    }

    saveMapXml(mapId: string, map: Document, _pref?: string, events?: SaveEvents): void {
        this.writing += 1;
        localMapStore
            .save(refOf(mapId), new XMLSerializer().serializeToString(map))
            .then(
                () => events?.onSuccess(),
                (cause: unknown) => {
                    console.error('The map could not be saved', cause);
                    const error = { errorType: 'unexpected', severity: 'SEVERE', message: this.failure() } as const;
                    this.triggerError(error);
                    events?.onError(error);
                },
            )
            .finally(() => {
                this.writing -= 1;
            });
    }

    override isSafeToLeave(): boolean {
        return this.writing === 0;
    }

    discardChanges(): void {
        // Each change is in the file already.
    }
}
