import type { PaletteMode } from '@mui/material/styles';
import AppConfig from '@webapp/classes/app-config';
import type Client from '@webapp/classes/client';
import type { MapInfo } from '@webapp/classes/client';
import { fetchLinkedMap } from '@webapp/classes/map-links';
import queryClient from '@webapp/queryClient';
import { localMapStore } from '../../persistence/localMapStore';
import { parseLocalId } from '../../persistence/mapRef';

/** Drawn at one size: it is an SVG, and what shows it scales it. */
export const PICTURE_SIZE = { width: 320, height: 160 };

/** A list of many maps does not ask the API for all of them at once. */
const MAX_AT_ONCE = 4;
let running = 0;
const waiting: (() => void)[] = [];

const inLine = async <T>(work: () => Promise<T>, signal: AbortSignal): Promise<T> => {
    if (running >= MAX_AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
    else running += 1;
    try {
        // It went out of the list while it waited.
        signal.throwIfAborted();
        return await work();
    } finally {
        const next = waiting.shift();
        if (next) next();
        else running -= 1;
    }
};

const xmlOf = async (id: string, client: Client): Promise<string | undefined> => {
    const ref = parseLocalId(id);
    if (ref) return localMapStore.load(ref);
    if (!AppConfig.isRestClient()) return (await client.fetchMapMetadata(id, true)).xml;
    // The web app keeps it for a minute: it is only asked for again because the map changed.
    queryClient.removeQueries({ queryKey: ['linkedMap', id] });
    return fetchLinkedMap(id);
};

/** The picture of a map, as the address of an image. Null when it has none: it is too big, or damaged. */
export const drawMapPicture = async (xml: string | undefined, variant: PaletteMode): Promise<string | null> => {
    if (!xml) return null;
    // By path: the barrel of mindplot brings all the editor.
    const { createMapPreview } = await import('@wisemapping/mindplot/components/preview/mapPreview');
    const preview = createMapPreview(xml, { size: PICTURE_SIZE, variant });
    return preview.status === 'ready' ? `data:image/svg+xml,${encodeURIComponent(preview.svg)}` : null;
};

/** Not under the key of the maps, which is read again after each change: only that of the map counts here. */
export const pictureKey = ({ id, lastModificationTime }: MapInfo, variant: PaletteMode): string[] => [
    'map-picture',
    id,
    lastModificationTime,
    variant,
];

export const loadMapPicture = (
    { id }: MapInfo,
    client: Client,
    variant: PaletteMode,
    signal: AbortSignal,
): Promise<string | null> => inLine(async () => drawMapPicture(await xmlOf(id, client), variant), signal);
