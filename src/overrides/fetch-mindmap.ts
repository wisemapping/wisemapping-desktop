import { Mindmap, PersistenceManager } from '@wisemapping/mindplot';
import { fetchMindmap as fetchFromApi } from '@webapp/components/editor-page/PersistenceManagerUtils';
import { parseMap } from '../persistence/LocalFilePersistenceManager';
import { localMapStore } from '../persistence/localMapStore';
import { parseLocalId } from '../persistence/mapRef';

/** The export dialog reads the map with it: the ones of this device come from their file. */
export const fetchMindmap = async (mapId: string): Promise<Mindmap> => {
    const ref = parseLocalId(mapId);
    return ref ? PersistenceManager.loadFromDom(mapId, parseMap(await localMapStore.load(ref))) : fetchFromApi(mapId);
};
