/** A map of this device: its folder, and the name of its file without the extension. */
export type LocalMapRef = { folderId: string; mapId: string };

const PREFIX = 'local~';

const toBase64Url = (text: string): string =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

const fromBase64Url = (text: string): string =>
    new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0)),
    );

/** The id it has in the addresses of the app, where the maps of the cloud have their hash. */
export const toLocalId = ({ folderId, mapId }: LocalMapRef): string =>
    `${PREFIX}${toBase64Url(folderId)}~${toBase64Url(mapId)}`;

export const isLocalId = (id: string): boolean => id.startsWith(PREFIX);

/** An address can be written by hand: a name that leaves the folder of the maps is refused. */
const isName = (name: string): boolean => name !== '' && !/^\.+$/.test(name) && !/[\\/\0]/.test(name);

export const parseLocalId = (id: string): LocalMapRef | undefined => {
    if (!isLocalId(id)) return undefined;
    try {
        const [folderId = '', mapId = ''] = id.slice(PREFIX.length).split('~').map(fromBase64Url);
        return isName(folderId) && isName(mapId) ? { folderId, mapId } : undefined;
    } catch {
        return undefined;
    }
};
