/**
 * Registry of user-created folders that live on this device only
 * ("local" — as opposed to server-side cloud categories).
 *
 * Folder metadata (id, name) lives in localStorage; the on-disk
 * directory itself is created by `localMapStore.ensureFolder()`,
 * which is invoked from `add()` here. Map .wxml content is written
 * by `localMapStore` into `appDataDir()/local/<folderId>/`. Move-to-
 * cloud (uploading via apiClient.importMap, then deleting the local
 * file) is a follow-up.
 *
 * `mapIds` is kept on the folder shape for forwards-compat but is
 * not currently the source of truth — listing maps reads the
 * filesystem via `localMapStore.listMaps(folderId)`.
 */
import { localMapStore } from './localMapStore';
const KEY = 'wisemapping.localFolders';

export interface LocalFolder {
    id: string;
    name: string;
    /** Map IDs stored locally inside this folder. Empty for v1. */
    mapIds: string[];
}

type Listener = (folders: LocalFolder[]) => void;
const listeners = new Set<Listener>();

const DEFAULT_FOLDER_NAME = 'My Maps';

function read(): LocalFolder[] {
    try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as LocalFolder[];
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
    } catch {
        // fall through to seed
    }
    // First boot (or corrupted/empty store): seed one default folder so
    // the LOCAL section isn't empty out of the box.
    const seeded: LocalFolder[] = [
        {
            id: `local-${Date.now()}-default`,
            name: DEFAULT_FOLDER_NAME,
            mapIds: [],
        },
    ];
    localStorage.setItem(KEY, JSON.stringify(seeded));
    return seeded;
}

function write(folders: LocalFolder[]): void {
    localStorage.setItem(KEY, JSON.stringify(folders));
    listeners.forEach((l) => l(folders));
}

export const localFolders = {
    list(): LocalFolder[] {
        return read();
    },
    async add(name: string): Promise<LocalFolder> {
        const folder: LocalFolder = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: name.trim() || 'New folder',
            mapIds: [],
        };
        await localMapStore.ensureFolder(folder.id);
        write([...read(), folder]);
        return folder;
    },
    rename(id: string, name: string): void {
        write(read().map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f)));
    },
    async remove(id: string): Promise<void> {
        write(read().filter((f) => f.id !== id));
        try {
            await localMapStore.removeFolder(id);
        } catch (err) {
            console.error(`Failed to remove local folder dir ${id}:`, err);
        }
    },
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
