/**
 * Filesystem-backed CRUD for local maps. Mirrors wisemapping-desktop's
 * FileManager: one .wxml file per map, organized into folders. Files
 * live under the user's Documents folder so they're discoverable from
 * Finder / Explorer / Files:
 *
 *   ~/Documents/WiseMapping/<folderId>/<mapId>.wxml         (macOS, Linux, Windows)
 *   <app-sandbox>/Documents/WiseMapping/<folderId>/...      (iOS — Files app exposes the sandboxed Documents dir)
 *
 * Tauri's BaseDirectory.Document picks the right path on every target.
 * The folder *names* and IDs come from `localFolders.ts` (localStorage);
 * this module owns the actual file content. Map metadata (title) is
 * extracted from the central topic of each .wxml on read.
 */
import {
    BaseDirectory,
    create,
    exists,
    mkdir,
    readDir,
    readTextFile,
    remove,
    stat,
    writeTextFile,
} from '@tauri-apps/plugin-fs';

const ROOT = 'WiseMapping';
const BASE = BaseDirectory.Document;

export interface LocalMapMetadata {
    id: string;
    folderId: string;
    title: string;
    /** ms since epoch, from the file's mtime. */
    modified: number;
}

const DEFAULT_XML = (title: string) =>
    `<map name="local" version="tango" theme="prism" layout="mindmap">\n` +
    `    <topic central="true" text="${escapeXml(title)}" id="1" fontStyle=";;#ffffff;;;"/>\n` +
    `</map>`;

function escapeXml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function folderPath(folderId: string): string {
    return `${ROOT}/${folderId}`;
}

function mapPath(folderId: string, mapId: string): string {
    return `${folderPath(folderId)}/${mapId}.wxml`;
}

function uuid(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function titleFromXml(xml: string): string {
    const m = xml.match(/<topic[^>]*central="true"[^>]*text="([^"]*)"/);
    return m ? unescapeXml(m[1]) : 'Untitled';
}

function unescapeXml(s: string): string {
    return s
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, '>')
        .replace(/&lt;/g, '<')
        .replace(/&amp;/g, '&');
}

async function ensureRoot(): Promise<void> {
    if (!(await exists(ROOT, { baseDir: BASE }))) {
        await mkdir(ROOT, { baseDir: BASE, recursive: true });
    }
}

export const localMapStore = {
    /** Make sure the per-folder directory exists. Safe to call repeatedly. */
    async ensureFolder(folderId: string): Promise<void> {
        await ensureRoot();
        const path = folderPath(folderId);
        if (!(await exists(path, { baseDir: BASE }))) {
            await mkdir(path, { baseDir: BASE, recursive: true });
        }
    },

    async removeFolder(folderId: string): Promise<void> {
        const path = folderPath(folderId);
        if (await exists(path, { baseDir: BASE })) {
            await remove(path, { baseDir: BASE, recursive: true });
        }
    },

    async listMaps(folderId: string): Promise<LocalMapMetadata[]> {
        await this.ensureFolder(folderId);
        const entries = await readDir(folderPath(folderId), { baseDir: BASE });
        const wxml = entries.filter((e) => e.isFile && e.name?.endsWith('.wxml'));
        const out: LocalMapMetadata[] = [];
        for (const e of wxml) {
            const id = e.name!.slice(0, -'.wxml'.length);
            const path = mapPath(folderId, id);
            try {
                const xml = await readTextFile(path, { baseDir: BASE });
                let modified = 0;
                try {
                    const s = await stat(path, { baseDir: BASE });
                    // s.mtime is a Date | null
                    modified = s.mtime ? new Date(s.mtime).getTime() : 0;
                } catch {
                    // stat optional — if unavailable just leave modified at 0.
                }
                out.push({ id, folderId, title: titleFromXml(xml), modified });
            } catch (err) {
                console.error(`Skipping unreadable local map ${path}:`, err);
            }
        }
        return out.sort((a, b) => b.modified - a.modified);
    },

    async loadMapXml(folderId: string, mapId: string): Promise<string> {
        return await readTextFile(mapPath(folderId, mapId), { baseDir: BASE });
    },

    async saveMapXml(folderId: string, mapId: string, xml: string): Promise<void> {
        await this.ensureFolder(folderId);
        await writeTextFile(mapPath(folderId, mapId), xml, { baseDir: BASE });
    },

    async createMap(folderId: string, title: string): Promise<LocalMapMetadata> {
        await this.ensureFolder(folderId);
        const id = uuid();
        const xml = DEFAULT_XML(title);
        const path = mapPath(folderId, id);
        // `create` opens for writing and truncates if exists.
        const file = await create(path, { baseDir: BASE });
        await file.write(new TextEncoder().encode(xml));
        await file.close();
        return { id, folderId, title, modified: Date.now() };
    },

    async deleteMap(folderId: string, mapId: string): Promise<void> {
        const path = mapPath(folderId, mapId);
        if (await exists(path, { baseDir: BASE })) {
            await remove(path, { baseDir: BASE });
        }
    },
};
