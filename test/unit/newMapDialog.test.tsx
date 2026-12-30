import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type Client from '@webapp/classes/client';
import webEnglish from '@webapp/compiled-lang/en.json';
import { leaveTo } from '@webapp/utils/redirect';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider, type MessageFormatElement } from 'react-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import english from '../../src/i18n/en.json';
import { DEFAULT_FOLDER_ID, localMapStore } from '../../src/persistence/localMapStore';
import NewMapDialog from '../../src/screens/home/NewMapDialog';

vi.mock('@webapp/utils/redirect', () => ({ leaveTo: vi.fn() }));

let root: Root;
const createMap = vi.fn<Client['createMap']>();

const button = (text: string): HTMLButtonElement =>
    [...document.querySelectorAll('button')].find(({ textContent }) => textContent === text)!;
const click = (text: string): Promise<void> => act(async () => button(text).click());

beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    localStorage.clear();
    vi.mocked(leaveTo).mockReset();
    createMap.mockReset();
    root = createRoot(document.body.appendChild(document.createElement('div')));
    const messages = { ...webEnglish, ...english } as unknown as Record<string, MessageFormatElement[]>;
    await act(async () =>
        root.render(
            <IntlProvider locale="en" messages={messages}>
                <QueryClientProvider client={new QueryClient()}>
                    <NewMapDialog
                        kind="create"
                        cloud={{ createMap } as unknown as Client}
                        isGuest={false}
                        isCloudReachable
                        folders={[{ id: DEFAULT_FOLDER_ID, name: undefined }]}
                        folderId={undefined}
                        onClose={() => undefined}
                    />
                </QueryClientProvider>
            </IntlProvider>,
        ),
    );
    await act(async () => {
        const name = document.querySelector<HTMLInputElement>('input')!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Ideas');
        name.dispatchEvent(new Event('input', { bubbles: true }));
    });
});
afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
});

test('a map that the cloud could not take is kept on this device, if the user wants', async () => {
    createMap.mockRejectedValue({ msg: 'Network Error' });
    await click('Create');
    await vi.waitFor(() => expect(button('Keep it on this device')).toBeTruthy());
    expect(leaveTo).not.toHaveBeenCalled();
    expect(await localMapStore.maps(DEFAULT_FOLDER_ID)).toEqual([]);

    await click('Keep it on this device');
    await vi.waitFor(() => expect(leaveTo).toHaveBeenCalledWith(expect.stringMatching(/^\/c\/maps\/local~.+\/edit$/)));
    expect((await localMapStore.maps(DEFAULT_FOLDER_ID)).map(({ title }) => title)).toEqual(['Ideas']);
    expect(createMap).toHaveBeenCalledTimes(1);
});

test('one that the cloud refuses is not: the user is told why', async () => {
    createMap.mockRejectedValue({ status: 400, fields: { title: 'You already have a map with this name' } });
    await click('Create');
    await vi.waitFor(() => expect(document.querySelector('[role=alert]')?.textContent).toContain('already have a map'));
    expect(button('Keep it on this device')).toBeUndefined();
});
