import { beforeEach, describe, expect, test, vi } from 'vitest';
import { files } from '../../src/persistence/files';
import { LocalClient } from '../../src/persistence/LocalClient';
import { DEFAULT_FOLDER_ID, localMapStore } from '../../src/persistence/localMapStore';
import { isLocalId, parseLocalId, toLocalId } from '../../src/persistence/mapRef';

const MAP = '<map version="tango"><topic central="true" id="1" text="Written &amp; read"/></map>';

beforeEach(() => localStorage.clear());

describe('the ids of the maps of this device', () => {
    test('go into an address and come back, whatever the file is called', () => {
        const ref = { folderId: 'my-maps', mapId: 'Año 2026 ~ ideas 🗺️' };
        const id = toLocalId(ref);
        expect(id).toMatch(/^[\w~-]+$/);
        expect(isLocalId(id)).toBe(true);
        expect(parseLocalId(id)).toEqual(ref);
    });

    test.each([
        toLocalId({ folderId: '..', mapId: 'x' }),
        toLocalId({ folderId: 'a', mapId: '../../secret' }),
        toLocalId({ folderId: 'a', mapId: 'b\\c' }),
        'local~',
        'local~%%%~x',
        '0123456789abcdef0123456789abcdef',
    ])('do not take %s for a map', (id) => expect(parseLocalId(id)).toBeUndefined());
});

describe('the maps of this device', () => {
    test('begin with a folder', async () => {
        expect(await localMapStore.folders()).toEqual([{ id: DEFAULT_FOLDER_ID, name: undefined }]);
    });

    test('keep the folders of the first versions, and their maps', async () => {
        await files.write('local-1/old.wxml', MAP);
        localStorage.setItem('wisemapping.localFolders', JSON.stringify([{ id: 'local-1', name: 'Work', mapIds: [] }]));

        expect(await localMapStore.folders()).toEqual([{ id: 'local-1', name: 'Work' }]);
        expect((await localMapStore.maps('local-1'))[0]?.title).toBe('Written & read');
        expect(localStorage.getItem('wisemapping.localFolders')).toBeNull();
    });

    test('are found although the details of the folder are damaged', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await files.write('f/a.wxml', MAP);
        await files.write('f/folder.json', '{"maps":');
        expect((await localMapStore.maps('f')).map(({ title }) => title)).toEqual(['Written & read']);
    });

    test('go to another folder with their details', async () => {
        const { id } = await localMapStore.addFolder('Other');
        const ref = await localMapStore.create(DEFAULT_FOLDER_ID, { title: 'T', description: 'D', starred: true }, MAP);
        await localMapStore.moveTo(ref, id);

        expect(await localMapStore.maps(DEFAULT_FOLDER_ID)).toEqual([]);
        const [moved] = await localMapStore.maps(id);
        expect(moved).toMatchObject({ title: 'T', description: 'D', starred: true });
        expect(await localMapStore.load(moved!)).toBe(MAP);
    });

    test('do not lose changes made at the same time', async () => {
        await Promise.all(['a', 'b', 'c'].map((title) => localMapStore.create('f', { title })));
        expect((await localMapStore.maps('f')).map(({ title }) => title).sort()).toEqual(['a', 'b', 'c']);
    });
});

describe('the client of the maps of this device', () => {
    test('does what the dialogs of the web app ask for', async () => {
        const client = new LocalClient('f');
        const id = await client.createMap({ title: 'Plan <1>', description: 'D' });
        await client.renameMap(id, { title: 'Renamed' });
        await client.updateStarred(id, true);
        const copy = await client.duplicateMap(id, { title: 'Copy' });

        expect(await client.fetchMapMetadata(id, true)).toMatchObject({
            title: 'Renamed',
            description: 'D',
            starred: true,
            role: 'owner',
            xml: expect.stringContaining('Plan &lt;1&gt;'),
        });
        await client.deleteMap(id);
        expect((await client.fetchAllMaps()).map(({ id: left }) => left)).toEqual([copy]);
    });

    test('says that the rest needs an account', async () => {
        await expect(new LocalClient().fetchAccountInfo()).rejects.toMatchObject({ isAuth: true });
    });
});
