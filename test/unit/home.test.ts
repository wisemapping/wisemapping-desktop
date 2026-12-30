import type { MapInfo } from '@webapp/classes/client';
import { expect, test, vi } from 'vitest';
import { LocalClient } from '../../src/persistence/LocalClient';
import { actionsOf } from '../../src/screens/home/MapMenu';
import { isInSection, isThere, moveToCloud, search } from '../../src/screens/home/model';

const map = (changes: Partial<MapInfo> = {}): MapInfo => ({
    id: 'a'.repeat(32),
    title: 'Trip',
    description: '',
    starred: false,
    labels: [],
    createdBy: '',
    creationTime: '',
    lastModificationBy: '',
    lastModificationTime: '2026-01-10T00:00:00Z',
    public: false,
    role: 'owner',
    ...changes,
});

test('a viewer is offered neither what is of the owner nor the history', () => {
    const viewer = actionsOf(map({ role: 'viewer' }), { isGuest: false, folders: 1 });
    expect(viewer).not.toEqual(expect.arrayContaining(['share']));
    expect(viewer).not.toContain('rename');
    expect(viewer).not.toContain('history');
    expect(actionsOf(map(), { isGuest: false, folders: 1 })).toEqual(
        expect.arrayContaining(['share', 'rename', 'history', 'save-on-device']),
    );
});

test('a map of this device goes to the cloud only with an account', () => {
    const local = map({ id: 'local~YQ~Yg' });
    expect(actionsOf(local, { isGuest: false, folders: 2 })).toEqual(
        expect.arrayContaining(['move-to-cloud', 'move-to-folder']),
    );
    const guest = actionsOf(local, { isGuest: true, folders: 1 });
    expect(guest).not.toContain('move-to-cloud');
    expect(guest).not.toContain('move-to-folder');
    expect(guest).not.toContain('share');
});

test('a map stays on this device when the cloud does not take it', async () => {
    const client = new LocalClient('f');
    const id = await client.createMap({ title: 'Mine' });
    const info = await client.fetchMapInfo(id);
    const cloud = { importMap: vi.fn(() => Promise.reject(new Error('no'))), fetchMapMetadata: vi.fn() };
    await expect(moveToCloud(cloud, info)).rejects.toThrow('no');
    expect((await client.fetchMapInfo(id)).title).toBe('Mine');

    cloud.importMap.mockResolvedValue('x' as never);
    await moveToCloud(cloud, info);
    await expect(client.fetchMapInfo(id)).rejects.toThrow();
});

test('the sections, the search and what was open the last time', () => {
    const now = Date.parse('2026-01-12T00:00:00Z');
    expect(isInSection(map(), 'recents', now)).toBe(true);
    expect(isInSection(map({ lastModificationTime: '2025-12-01T00:00:00Z' }), 'recents', now)).toBe(false);
    expect(isInSection(map({ role: 'editor' }), 'shared')).toBe(true);
    expect(search([map(), map({ title: 'Work' })], ' tRi ')).toHaveLength(1);
    expect(isThere({ kind: 'folder', folderId: 'gone' }, { isGuest: false, folders: [], labels: [] })).toBe(false);
    expect(isThere({ kind: 'cloud', section: 'all' }, { isGuest: true, folders: [], labels: [] })).toBe(false);
});
