import type { MapInfo } from '@webapp/classes/client';
import type Client from '@webapp/classes/client';
import AppConfig from '@webapp/classes/app-config';
import { expect, test, vi } from 'vitest';
import * as links from '../../src/overrides/map-link';
import { LocalClient } from '../../src/persistence/LocalClient';
import { drawMapPicture, loadMapPicture, pictureKey } from '../../src/screens/home/mapPicture';

const xmlOf = (topics: number): string =>
    `<map name="a" version="tango"><topic central="true" text="Trip" id="1">${Array.from(
        { length: topics },
        (_, i) => `<topic position="200,${i}" order="${i}" text="T${i}" id="${i + 2}"/>`,
    ).join('')}</topic></map>`;
const signal = new AbortController().signal;
const cloudMap = { id: 'a'.repeat(32), lastModificationTime: '1' } as MapInfo;

test('a map has a picture, unless it is too big, damaged or empty', async () => {
    const picture = await drawMapPicture(xmlOf(3), 'light');
    expect(decodeURIComponent(picture!)).toMatch(/^data:image\/svg\+xml,<svg.*Trip/s);
    expect(await drawMapPicture(xmlOf(3), 'dark')).not.toBe(picture);
    expect(await drawMapPicture(xmlOf(500), 'light')).toBeNull();
    expect(await drawMapPicture('<map', 'light')).toBeNull();
    // The API answers without a body when there is none.
    expect(await drawMapPicture('', 'light')).toBeNull();
});

test('the one of a map of this device comes from its file', async () => {
    const client = new LocalClient('f');
    const map = await client.fetchMapInfo(await client.createMap({ title: 'Garden' }));
    expect(decodeURIComponent((await loadMapPicture(map, client, 'light', signal))!)).toContain('Garden');
});

test('the one of a map of the cloud is asked for again only when the map changes, a few at a time', async () => {
    vi.spyOn(AppConfig, 'isRestClient').mockReturnValue(true);
    vi.spyOn(AppConfig, 'getApiBaseUrl').mockReturnValue('https://api.example.com');
    let atOnce = 0;
    let most = 0;
    const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        most = Math.max(most, ++atOnce);
        await new Promise((resolve) => setTimeout(resolve, 5));
        atOnce -= 1;
        return new Response(xmlOf(1));
    });
    const maps = Array.from({ length: 10 }, (_, i) => ({ ...cloudMap, id: `${i}`.repeat(32) }));
    const pictures = await Promise.all(maps.map((map) => loadMapPicture(map, {} as Client, 'light', signal)));
    expect(pictures.every(Boolean)).toBe(true);
    expect(most).toBe(4);
    expect(fetched.mock.calls[0]?.[0]).toBe(
        `https://api.example.com/api/restful/maps/${'0'.repeat(32)}/document/preview`,
    );
    expect(pictureKey(cloudMap, 'light')).not.toEqual(pictureKey({ ...cloudMap, lastModificationTime: '2' }, 'light'));

    // One that fails leaves its place to the next ones.
    fetched.mockRejectedValue(new TypeError('no network'));
    await Promise.allSettled(maps.map((map) => loadMapPicture(map, {} as Client, 'light', signal)));
    fetched.mockImplementation(async () => new Response(xmlOf(1)));
    expect(await loadMapPicture(cloudMap, {} as Client, 'light', signal)).toBeTruthy();
});

test('the links between maps have the address of the web app', () => {
    const id = 'b'.repeat(32);
    expect(links.mapUrlOf(id)).toBe(`https://app.wisemapping.com/c/maps/${id}/edit`);
    expect(links.mapIdOnThisServer(links.mapUrlOf(id))).toBe(id);
    expect(links.mapIdOnThisServer(`https://maps.example.com/c/maps/${id}/edit`)).toBeUndefined();
    expect(links.ownMapIdOfUrl(links.mapUrlOf('12'))).toBe('12');
});
