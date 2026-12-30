import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { saveBeforeLeaving } from '../../src/platform/closing';
import { fileNameOf, installDownloads } from '../../src/platform/downloads';
import { API_URL, WEB_URL } from '../../src/platform/env';
import { destinationOf } from '../../src/platform/links';
import { NativeWebSocket } from '../../src/platform/NativeWebSocket';
import { createNativeFetch } from '../../src/platform/nativeFetch';
import { trackWork } from '../../src/platform/pendingWork';

vi.mock('@tauri-apps/api/core', () => ({
    invoke: vi.fn(),
    Channel: class {
        onmessage = (_: unknown) => undefined;
    },
}));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn(), ask: vi.fn(() => Promise.resolve(false)) }));
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile: vi.fn() }));

const native = vi.mocked(invoke);
beforeEach(() => {
    vi.clearAllMocks();
    native.mockReset();
});

describe('a request', () => {
    const browserFetch = vi.fn(() => Promise.resolve(new Response('browser')));
    const nativeFetch = createNativeFetch(browserFetch);
    const answer = (status: number, body = '') => native.mockResolvedValue({ status, headers: {}, body });

    test('to the API is made by the app, with its method, headers and body', async () => {
        answer(200, '{"a":1}');
        const response = await nativeFetch(`${API_URL}/api/x`, {
            method: 'PUT',
            headers: { 'Content-Type': 'text/plain' },
            body: '<map/>',
        });
        expect(await response.json()).toEqual({ a: 1 });
        const { req } = native.mock.calls[0]![1] as { req: { headers: Record<string, string> } };
        expect(req).toMatchObject({ method: 'PUT', url: `${API_URL}/api/x`, body: '<map/>' });
        expect(req.headers['content-type']).toBe('text/plain');
        expect(browserFetch).not.toHaveBeenCalled();
    });

    test.each([204, 304])('answered with %i has no body', async (status) => {
        answer(status);
        expect((await nativeFetch(`${API_URL}/api/x`)).status).toBe(status);
    });

    test('to another host, although it begins alike, is the one of the browser', async () => {
        await nativeFetch(`${API_URL}.example.com/x`);
        expect(browserFetch).toHaveBeenCalled();
        expect(native).not.toHaveBeenCalled();
    });

    test('fails as in a browser without network, and when it is given up', async () => {
        native.mockRejectedValue('dns');
        await expect(nativeFetch(`${API_URL}/api/x`)).rejects.toBeInstanceOf(TypeError);

        native.mockReturnValue(new Promise(() => undefined));
        const controller = new AbortController();
        const request = nativeFetch(`${API_URL}/api/x`, { signal: controller.signal });
        controller.abort();
        await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    });
});

describe('a socket', () => {
    const open = () => {
        native.mockResolvedValue(undefined);
        const socket = new NativeWebSocket('wss://api/x', ['p']);
        const { onEvent } = native.mock.calls[0]![1] as unknown as {
            onEvent: { onmessage: (event: unknown) => void };
        };
        return { socket, receive: (event: unknown) => onEvent.onmessage(event) };
    };

    test('opens, sends in order, receives and closes', async () => {
        const { socket, receive } = open();
        expect(() => socket.send('early')).toThrow(/not open/);
        const seen: string[] = [];
        socket.onopen = () => seen.push('open');
        socket.onmessage = ({ data }) => seen.push(String(data));
        socket.addEventListener('close', (event) => {
            const { code, wasClean } = event as CloseEvent;
            seen.push(`${code} ${wasClean}`);
        });
        receive({ type: 'open', id: 7, protocol: 'p' });
        socket.send('1');
        socket.send('2');
        await vi.waitFor(() => expect(native).toHaveBeenCalledTimes(3));
        expect(native.mock.calls.slice(1).map(([, args]) => args)).toEqual([
            { id: 7, data: '1' },
            { id: 7, data: '2' },
        ]);
        receive({ type: 'message', data: 'hello' });
        receive({ type: 'close', code: 1000, reason: '' });
        receive({ type: 'message', data: 'late' });
        expect(seen).toEqual(['open', 'hello', '1000 true']);
    });

    test('closed while it opens does not open', async () => {
        const { socket, receive } = open();
        socket.onopen = vi.fn();
        socket.close(1000);
        receive({ type: 'open', id: 7, protocol: '' });
        await vi.waitFor(() =>
            expect(native).toHaveBeenLastCalledWith('socket_close', expect.objectContaining({ id: 7, code: 1000 })),
        );
        expect(socket.onopen).not.toHaveBeenCalled();
    });
});

test('a link goes to a page of the app, to the browser, or nowhere', () => {
    expect(destinationOf('/c/maps/x/edit?a=1')).toEqual({ kind: 'page', path: '/c/maps/x/edit?a=1' });
    expect(destinationOf(`${WEB_URL}/c/maps/x/public`)).toEqual({ kind: 'page', path: '/c/maps/x/public' });
    expect(destinationOf(`${WEB_URL}/c/registration`)?.kind).toBe('external');
    expect(destinationOf('https://example.com/c/maps/x')?.kind).toBe('external');
    expect(destinationOf('mailto:a@b.c')?.kind).toBe('external');
    expect(destinationOf('javascript:alert(1)')).toBeUndefined();
    expect(destinationOf('file:///etc/passwd')).toBeUndefined();
});

test('an export asks where, and is written there', async () => {
    expect(fileNameOf('a/b: c?.png')).toBe('a-b- c-.png');
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response('data'))),
    );
    vi.mocked(save).mockResolvedValue('/tmp/plan.mm');
    installDownloads((error) => {
        throw error;
    });
    const link = document.createElement('a');
    link.href = 'data:text/plain,data';
    link.download = 'plan.mm';
    link.click();
    await vi.waitFor(() => expect(writeFile).toHaveBeenCalledWith('/tmp/plan.mm', expect.any(Uint8Array)));
    expect(save).toHaveBeenCalledWith({ defaultPath: 'plan.mm', filters: [{ name: 'MM', extensions: ['mm'] }] });
    vi.unstubAllGlobals();
});

test('a window waits for what is being saved before it closes', async () => {
    let saved = false;
    const leaving = (event: Event) => {
        if (saved) return;
        event.preventDefault();
        void trackWork(
            new Promise<void>((resolve) =>
                setTimeout(() => {
                    saved = true;
                    resolve();
                }, 80),
            ),
        );
    };
    window.addEventListener('beforeunload', leaving);
    expect(await saveBeforeLeaving(() => 'Leave?')).toBe(true);
    window.removeEventListener('beforeunload', leaving);
});
