/**
 * Registry of user-created folders that live on this device only
 * ("local" — as opposed to server-side cloud categories).
 *
 * For now this only persists the folder *metadata* (id, name, mapIds)
 * in localStorage — that's enough to render the sidebar. The actual
 * map XML will follow the same approach as wisemapping-desktop's
 * FileManager: one .wxml file per map, written through Tauri's fs
 * plugin into `appDataDir()/local/<folderId>/<mapId>.wxml`. Adding
 * that store + an `apiClient.importMap`-based "move to cloud" action
 * is the next step.
 */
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
    add(name: string): LocalFolder {
        const folder: LocalFolder = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: name.trim() || 'New folder',
            mapIds: [],
        };
        write([...read(), folder]);
        return folder;
    },
    rename(id: string, name: string): void {
        write(read().map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f)));
    },
    remove(id: string): void {
        write(read().filter((f) => f.id !== id));
    },
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
