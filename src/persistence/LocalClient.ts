import type Client from '@webapp/classes/client';
import type { BasicMapInfo, ErrorInfo, ImportMapInfo, MapInfo, MapMetadata } from '@webapp/classes/client';
import { DEFAULT_FOLDER_ID, localMapStore, type LocalMap } from './localMapStore';
import { parseLocalId, toLocalId, type LocalMapRef } from './mapRef';

/** Asked for something that only an account has. It is not an answer that a retry would change. */
const needsAccount = (): Promise<never> => Promise.reject<never>({ isAuth: true } satisfies ErrorInfo);

const refOf = (id: string): LocalMapRef => {
    const ref = parseLocalId(id);
    if (!ref) throw new Error(`Not a map of this device: ${id}`);
    return ref;
};

export const toMapInfo = (map: LocalMap): MapInfo => {
    const time = new Date(map.modified).toISOString();
    return {
        id: toLocalId(map),
        title: map.title,
        description: map.description,
        starred: map.starred,
        labels: [],
        createdBy: '',
        creationTime: time,
        lastModificationBy: '',
        lastModificationTime: time,
        public: false,
        role: 'owner',
    };
};

/**
 * The maps of this device as the web app expects those of its API, so that its dialogs (create,
 * import, rename, duplicate, export, delete) work on both.
 */
export class LocalClient implements Client {
    /** @param folderId Where the new maps go. */
    constructor(private readonly folderId = DEFAULT_FOLDER_ID) {}

    async createMap({ title, description }: BasicMapInfo): Promise<string> {
        return toLocalId(await localMapStore.create(this.folderId, { title, description: description ?? '' }));
    }

    async importMap({ title, description, content }: ImportMapInfo): Promise<string> {
        const xml = content instanceof ArrayBuffer ? new TextDecoder().decode(content) : content;
        return toLocalId(await localMapStore.create(this.folderId, { title, description: description ?? '' }, xml));
    }

    async duplicateMap(id: string, { title, description }: BasicMapInfo): Promise<string> {
        const ref = refOf(id);
        const xml = await localMapStore.load(ref);
        return toLocalId(await localMapStore.create(ref.folderId, { title, description: description ?? '' }, xml));
    }

    async renameMap(id: string, changes: Partial<BasicMapInfo>): Promise<void> {
        await localMapStore.update(refOf(id), changes);
    }

    async updateStarred(id: string, starred: boolean): Promise<void> {
        await localMapStore.update(refOf(id), { starred });
    }

    async deleteMap(id: string): Promise<void> {
        await localMapStore.delete(refOf(id));
    }

    async deleteMaps(ids: string[]): Promise<void> {
        for (const id of ids) await this.deleteMap(id);
    }

    async fetchAllMaps(): Promise<MapInfo[]> {
        const folders = await localMapStore.folders();
        return (await Promise.all(folders.map(({ id }) => localMapStore.maps(id)))).flat().map(toMapInfo);
    }

    async fetchMapInfo(id: string): Promise<MapInfo> {
        return toMapInfo(await localMapStore.map(refOf(id)));
    }

    async fetchMapMetadata(id: string, includeXml = false): Promise<MapMetadata> {
        const { labels: _labels, ...info } = await this.fetchMapInfo(id);
        return {
            ...info,
            creatorFullName: '',
            jsonProps: '{}',
            ...(includeXml && { xml: await localMapStore.load(refOf(id)) }),
        };
    }

    fetchLegacyMapId = needsAccount;
    fetchMapPermissions = needsAccount;
    addMapPermissions = needsAccount;
    deleteMapPermission = needsAccount;
    updateMapToPublic = needsAccount;
    createLabel = needsAccount;
    fetchLabels = needsAccount;
    deleteLabel = needsAccount;
    addLabelToMap = needsAccount;
    deleteLabelFromMap = needsAccount;
    fetchHistory = needsAccount;
    revertHistory = needsAccount;
    login = needsAccount;
    logout = needsAccount;
    deleteAccount = needsAccount;
    fetchAccountInfo = needsAccount;
    updateAccountLanguage = needsAccount;
    updateAccountPassword = needsAccount;
    updateAccountInfo = needsAccount;
    registerNewUser = needsAccount;
    resetPassword = needsAccount;
    resetPasswordFromToken = needsAccount;
    activateAccount = needsAccount;
    processGoogleCallback = needsAccount;
    processFacebookCallback = needsAccount;
    confirmAccountSync = needsAccount;

    onSessionExpired(): undefined {
        return undefined;
    }
}
