import * as web from '../../../wisemapping-frontend/packages/mindplot/src/components/model/mapLink';
import { WEB_URL } from '../platform/env';

/*
 * The links between maps. The web app writes them with the address of its page, which here is the one of
 * the app (`tauri://localhost`): nobody else could open them.
 */

export const isMapId = web.isMapId;
export const mapIdOfUrl = web.mapIdOfUrl;

export const mapUrlOf = (id: string): string => `${WEB_URL}/c/maps/${id}/edit`;

export const mapIdOnThisServer = (url: string): string | undefined => {
    const id = mapIdOfUrl(url);
    return id !== undefined && new URL(url).origin === new URL(WEB_URL).origin ? id : undefined;
};

export const ownMapIdOfUrl = (url: string): string | undefined => {
    const id = mapIdOfUrl(url);
    return id !== undefined && /^\d+$/.test(id) && url === mapUrlOf(id) ? id : undefined;
};
