import type Client from '@webapp/classes/client';
import type { Label, MapInfo } from '@webapp/classes/client';
import { LocalClient, toMapInfo } from '../../persistence/LocalClient';
import { localMapStore, type LocalFolder } from '../../persistence/localMapStore';
import { parseLocalId } from '../../persistence/mapRef';

export type CloudSection = 'all' | 'recents' | 'shared' | 'starred' | 'public';

/** What the list shows. */
export type Selection =
    | { kind: 'cloud'; section: CloudSection }
    | { kind: 'label'; labelId: number }
    | { kind: 'folder'; folderId: string };

export type FolderWithMaps = LocalFolder & { maps: MapInfo[] };

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

export const isInSection = (map: MapInfo, section: CloudSection, now = Date.now()): boolean => {
    switch (section) {
        case 'all':
            return true;
        case 'recents':
            return now - Date.parse(map.lastModificationTime) <= RECENT_MS;
        case 'shared':
            return map.role !== 'owner';
        case 'starred':
            return map.starred;
        case 'public':
            return map.public;
    }
};

export const mapsOf = (selection: Selection, cloud: MapInfo[], folders: FolderWithMaps[]): MapInfo[] => {
    switch (selection.kind) {
        case 'cloud':
            return cloud.filter((map) => isInSection(map, selection.section));
        case 'label':
            return cloud.filter((map) => map.labels.some(({ id }) => id === selection.labelId));
        case 'folder':
            return folders.find(({ id }) => id === selection.folderId)?.maps ?? [];
    }
};

export const search = (maps: MapInfo[], text: string): MapInfo[] => {
    const wanted = text.trim().toLowerCase();
    return wanted ? maps.filter(({ title }) => title.toLowerCase().includes(wanted)) : maps;
};

/** The last one changed goes first. */
export const latestFirst = (maps: MapInfo[]): MapInfo[] =>
    maps.toSorted((a, b) => Date.parse(b.lastModificationTime) - Date.parse(a.lastModificationTime));

/** What was shown the last time may be gone: a folder that was deleted, a session that ended. */
export const isThere = (
    selection: Selection,
    { isGuest, folders, labels }: { isGuest: boolean; folders: LocalFolder[]; labels: Label[] },
): boolean => {
    switch (selection.kind) {
        case 'cloud':
            return !isGuest;
        case 'label':
            return !isGuest && labels.some(({ id }) => id === selection.labelId);
        case 'folder':
            return folders.some(({ id }) => id === selection.folderId);
    }
};

/** Under the key of the maps, so that the dialogs of the web app also refresh them. */
export const LOCAL_MAPS_KEY = ['maps', 'local'];

export const fetchFolders = async (): Promise<FolderWithMaps[]> => {
    const folders = await localMapStore.folders();
    return Promise.all(
        folders.map(async (folder) => ({ ...folder, maps: (await localMapStore.maps(folder.id)).map(toMapInfo) })),
    );
};

const refOf = (id: string) => {
    const ref = parseLocalId(id);
    if (!ref) throw new Error(`Not a map of this device: ${id}`);
    return ref;
};

type Cloud = Pick<Client, 'importMap' | 'fetchMapMetadata'>;

/** It is only deleted from here once the cloud has it. */
export const moveToCloud = async (cloud: Cloud, map: MapInfo): Promise<void> => {
    const content = await localMapStore.load(refOf(map.id));
    const { title, description } = map;
    await cloud.importMap({ title, description, contentType: 'application/xml', content });
    await localMapStore.delete(refOf(map.id));
};

export const saveOnDevice = async (cloud: Cloud, map: MapInfo, folderId: string): Promise<void> => {
    const { xml } = await cloud.fetchMapMetadata(map.id, true);
    if (!xml) throw new Error('The map came without its content');
    await new LocalClient(folderId).importMap({ title: map.title, description: map.description, content: xml });
};

export const moveToFolder = (map: MapInfo, folderId: string): Promise<void> =>
    localMapStore.moveTo(refOf(map.id), folderId);
