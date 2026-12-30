import {
    BaseDirectory,
    exists,
    mkdir,
    readDir,
    readTextFile,
    remove,
    rename,
    stat,
    writeTextFile,
} from '@tauri-apps/plugin-fs';
import { IN_APP } from '../platform/env';

/**
 * The files of the maps kept on this device. They are in the documents of the user, so that they are
 * found from the Finder, the Explorer or Files:
 *
 *   ~/Documents/WiseMapping/<folder>/<map>.wxml
 */
export interface Files {
    /** What is in a folder: nothing when there is no such folder. */
    list(path: string): Promise<{ name: string; isFolder: boolean }[]>;
    makeFolder(path: string): Promise<void>;
    /** Undefined when there is no such file. */
    read(path: string): Promise<string | undefined>;
    /** The whole content or, when it fails, the one from before. */
    write(path: string, content: string): Promise<void>;
    /** A file, or a folder with all that it has. */
    remove(path: string): Promise<void>;
    /** In milliseconds. 0 when the system does not tell it. */
    modified(path: string): Promise<number>;
}

const ROOT = 'WiseMapping';
const baseDir = BaseDirectory.Document;
const inRoot = (path: string): string => (path ? `${ROOT}/${path}` : ROOT);

const documents: Files = {
    async list(path) {
        if (!(await exists(inRoot(path), { baseDir }))) return [];
        const entries = await readDir(inRoot(path), { baseDir });
        return entries.map(({ name, isDirectory }) => ({ name, isFolder: isDirectory }));
    },
    makeFolder: (path) => mkdir(inRoot(path), { baseDir, recursive: true }),
    async read(path) {
        return (await exists(inRoot(path), { baseDir })) ? readTextFile(inRoot(path), { baseDir }) : undefined;
    },
    async write(path, content) {
        const partial = `${inRoot(path)}.tmp`;
        await writeTextFile(partial, content, { baseDir });
        await rename(partial, inRoot(path), { oldPathBaseDir: baseDir, newPathBaseDir: baseDir });
    },
    async remove(path) {
        if (await exists(inRoot(path), { baseDir })) await remove(inRoot(path), { baseDir, recursive: true });
    },
    async modified(path) {
        const { mtime } = await stat(inRoot(path), { baseDir });
        return mtime ? new Date(mtime).getTime() : 0;
    },
};

const PREFIX = 'wisemapping.files/';
type Stored = { content: string; modified: number };

/** Without the app (`yarn dev`, the tests), in the storage of the browser. */
const browserStorage: Files = {
    list(path) {
        const start = `${PREFIX}${path ? `${path}/` : ''}`;
        const found = new Map<string, boolean>();
        for (const key of Object.keys(localStorage)) {
            if (!key.startsWith(start) || key === start) continue;
            const [name = '', ...rest] = key.slice(start.length).split('/');
            found.set(name, rest.length > 0);
        }
        return Promise.resolve([...found].map(([name, isFolder]) => ({ name, isFolder })));
    },
    makeFolder(path) {
        localStorage.setItem(`${PREFIX}${path}/`, '');
        return Promise.resolve();
    },
    read(path) {
        const stored = localStorage.getItem(PREFIX + path);
        return Promise.resolve(stored === null ? undefined : (JSON.parse(stored) as Stored).content);
    },
    write(path, content) {
        const stored: Stored = { content, modified: Date.now() };
        localStorage.setItem(PREFIX + path, JSON.stringify(stored));
        return Promise.resolve();
    },
    remove(path) {
        Object.keys(localStorage)
            .filter((key) => key === PREFIX + path || key.startsWith(`${PREFIX}${path}/`))
            .forEach((key) => localStorage.removeItem(key));
        return Promise.resolve();
    },
    modified(path) {
        const stored = localStorage.getItem(PREFIX + path);
        return Promise.resolve(stored === null ? 0 : (JSON.parse(stored) as Stored).modified);
    },
};

export const files: Files = IN_APP ? documents : browserStorage;
