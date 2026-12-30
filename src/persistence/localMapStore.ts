import { trackWork } from '../platform/pendingWork';
import { files } from './files';
import type { LocalMapRef } from './mapRef';

export type LocalFolder = {
    id: string;
    /** Undefined while the user has not named it: the app shows a name in the user's language. */
    name?: string | undefined;
};

/** What a file does not say of its map. */
type MapDetails = { title?: string; description?: string; starred?: boolean };

/** Next to the maps of each folder, so that a copy of the folder has it too. */
type FolderFile = { name?: string | undefined; maps: Record<string, MapDetails> };

export type LocalMap = LocalMapRef & {
    title: string;
    description: string;
    starred: boolean;
    /** In milliseconds. */
    modified: number;
};

export const DEFAULT_FOLDER_ID = 'my-maps';
/** Where the maps of the previous desktop app are copied to (src-tauri/src/electron_maps.rs). */
export const ELECTRON_FOLDER_ID = 'wisemapping-desktop';

const EXTENSION = '.wxml';
const LEGACY_FOLDERS_KEY = 'wisemapping.localFolders';

const folderFile = (folderId: string): string => `${folderId}/folder.json`;
const mapFile = ({ folderId, mapId }: LocalMapRef): string => `${folderId}/${mapId}${EXTENSION}`;

const newId = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/** One change at a time, and all of them end before the window closes. */
let lastChange: Promise<unknown> = Promise.resolve();
const inTurn = <T>(change: () => Promise<T>): Promise<T> => {
    const result = lastChange.then(change, change);
    lastChange = result;
    return trackWork(result);
};

const readFolder = async (folderId: string): Promise<FolderFile> => {
    try {
        const parsed = JSON.parse((await files.read(folderFile(folderId))) ?? '{}') as Partial<FolderFile>;
        return { name: parsed.name, maps: parsed.maps ?? {} };
    } catch (error) {
        // The maps have to be found all the same: only their descriptions and stars are lost.
        console.error(`The details of the folder ${folderId} could not be read`, error);
        return { maps: {} };
    }
};

const changeFolder = async (folderId: string, change: (folder: FolderFile) => void): Promise<void> => {
    const folder = await readFolder(folderId);
    change(folder);
    await files.write(folderFile(folderId), JSON.stringify(folder, undefined, 2));
};

const changeDetails = ({ folderId, mapId }: LocalMapRef, details: MapDetails): Promise<void> =>
    changeFolder(folderId, ({ maps }) => {
        maps[mapId] = { ...maps[mapId], ...details };
    });

const titleOf = (xml: string): string | undefined => {
    const central = new DOMParser().parseFromString(xml, 'text/xml').querySelector('topic[central="true"]');
    const text = central?.getAttribute('text') ?? central?.querySelector(':scope > text')?.textContent;
    return text?.replace(/\s+/g, ' ').trim() || undefined;
};

const emptyMap = (title: string): string => {
    const doc = document.implementation.createDocument(null, 'map');
    const map = doc.documentElement;
    map.setAttribute('name', 'local');
    map.setAttribute('version', 'tango');
    map.setAttribute('theme', 'prism');
    map.setAttribute('layout', 'mindmap');
    const topic = doc.createElement('topic');
    topic.setAttribute('central', 'true');
    topic.setAttribute('text', title);
    topic.setAttribute('id', '1');
    map.appendChild(topic);
    return new XMLSerializer().serializeToString(doc);
};

/** The first versions had the names of the folders in the storage of the WebView. */
const migrateLegacyFolders = async (): Promise<void> => {
    const stored = localStorage.getItem(LEGACY_FOLDERS_KEY);
    if (stored === null) return;
    let legacy: { id: string; name: string }[] = [];
    try {
        legacy = JSON.parse(stored) as typeof legacy;
    } catch (error) {
        console.error('The names of the folders could not be read', error);
    }
    for (const { id, name } of legacy) {
        await files.makeFolder(id);
        await changeFolder(id, (folder) => {
            folder.name ??= name;
        });
    }
    localStorage.removeItem(LEGACY_FOLDERS_KEY);
};

const listFolderIds = async (): Promise<string[]> =>
    (await files.list('')).filter(({ name, isFolder }) => isFolder && !name.startsWith('.')).map(({ name }) => name);

const requireMap = async (ref: LocalMapRef): Promise<string> => {
    const xml = await files.read(mapFile(ref));
    if (xml === undefined) throw new Error(`There is no map ${mapFile(ref)}`);
    return xml;
};

const readMap = async (ref: LocalMapRef, details: MapDetails = {}): Promise<LocalMap> => ({
    ...ref,
    title: details.title ?? titleOf(await requireMap(ref)) ?? ref.mapId,
    description: details.description ?? '',
    starred: details.starred ?? false,
    modified: await files.modified(mapFile(ref)),
});

const createMap = async (
    folderId: string,
    details: MapDetails & { title: string },
    xml = emptyMap(details.title),
): Promise<LocalMapRef> => {
    const ref = { folderId, mapId: newId() };
    await files.makeFolder(folderId);
    await files.write(mapFile(ref), xml);
    await changeDetails(ref, details);
    return ref;
};

const deleteMap = async (ref: LocalMapRef): Promise<void> => {
    await files.remove(mapFile(ref));
    await changeFolder(ref.folderId, ({ maps }) => {
        delete maps[ref.mapId];
    });
};

/** The maps kept on this device. The files are what there is: nothing else lists them. */
export const localMapStore = {
    folders: (): Promise<LocalFolder[]> =>
        inTurn(async () => {
            await migrateLegacyFolders();
            let ids = await listFolderIds();
            if (ids.length === 0) {
                await files.makeFolder(DEFAULT_FOLDER_ID);
                ids = [DEFAULT_FOLDER_ID];
            }
            const folders = await Promise.all(ids.map(async (id) => ({ id, name: (await readFolder(id)).name })));
            return folders.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
        }),

    addFolder: (name: string): Promise<LocalFolder> =>
        inTurn(async () => {
            const id = `folder-${newId()}`;
            await files.makeFolder(id);
            await changeFolder(id, (folder) => {
                folder.name = name;
            });
            return { id, name };
        }),

    renameFolder: (id: string, name: string): Promise<void> =>
        inTurn(() =>
            changeFolder(id, (folder) => {
                folder.name = name;
            }),
        ),

    /** With all its maps. */
    deleteFolder: (id: string): Promise<void> => inTurn(() => files.remove(id)),

    /** The last changed first. A map that can not be read is left out. */
    async maps(folderId: string): Promise<LocalMap[]> {
        const [entries, { maps: details }] = await Promise.all([files.list(folderId), readFolder(folderId)]);
        const ids = entries
            .filter(({ name, isFolder }) => !isFolder && name.endsWith(EXTENSION))
            .map(({ name }) => name.slice(0, -EXTENSION.length));
        const read = await Promise.all(
            ids.map((mapId) =>
                readMap({ folderId, mapId }, details[mapId]).catch((error: unknown) => {
                    console.error(`The map ${mapId} could not be read`, error);
                    return undefined;
                }),
            ),
        );
        return read.filter((map) => map !== undefined).sort((a, b) => b.modified - a.modified);
    },

    async map(ref: LocalMapRef): Promise<LocalMap> {
        const { maps } = await readFolder(ref.folderId);
        // Also when its title is known, that it is there.
        await requireMap(ref);
        return readMap(ref, maps[ref.mapId]);
    },

    load: (ref: LocalMapRef): Promise<string> => requireMap(ref),

    save: (ref: LocalMapRef, xml: string): Promise<void> => inTurn(() => files.write(mapFile(ref), xml)),

    create: (folderId: string, details: MapDetails & { title: string }, xml?: string): Promise<LocalMapRef> =>
        inTurn(() => createMap(folderId, details, xml)),

    update: (ref: LocalMapRef, details: MapDetails): Promise<void> => inTurn(() => changeDetails(ref, details)),

    delete: (ref: LocalMapRef): Promise<void> => inTurn(() => deleteMap(ref)),

    moveTo: (ref: LocalMapRef, folderId: string): Promise<void> =>
        inTurn(async () => {
            if (ref.folderId === folderId) return;
            const { title, description, starred } = await readMap(ref, (await readFolder(ref.folderId)).maps[ref.mapId]);
            await createMap(folderId, { title, description, starred }, await requireMap(ref));
            await deleteMap(ref);
        }),
};
