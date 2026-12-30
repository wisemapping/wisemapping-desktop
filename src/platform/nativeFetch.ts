import { invoke } from '@tauri-apps/api/core';
import { API_URL } from './env';
import { trackWork } from './pendingWork';

interface NativeResponse {
    status: number;
    headers: Record<string, string>;
    body: string;
}

/** The answers that can not have a body: `Response` throws with one, even if it is empty. */
const WITHOUT_BODY = [101, 204, 205, 304];

export const isApiUrl = (url: string): boolean => url === API_URL || url.startsWith(`${API_URL}/`);

const send = async (request: Request): Promise<Response> => {
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const body = hasBody ? await request.text() : undefined;
    const { status, headers, body: text } = await invoke<NativeResponse>('api_request', {
        req: {
            method: request.method,
            url: request.url,
            headers: Object.fromEntries(request.headers),
            ...(body && { body }),
        },
    });
    return new Response(WITHOUT_BODY.includes(status) ? null : text, { status, headers });
};

const whenAborted = (signal: AbortSignal): Promise<never> =>
    new Promise((_, reject) => {
        const abort = () => reject(signal.reason);
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
    });

/**
 * `fetch`, with the requests to the API made by the app itself (`src-tauri/src/http.rs`): the API
 * does not take the ones of a page on `tauri://localhost`.
 */
export const createNativeFetch =
    (browserFetch: typeof fetch): typeof fetch =>
    (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!isApiUrl(url)) return browserFetch(input, init);
        const request = new Request(input, init);
        const sent = send(request);
        // A window that closes waits for what is being saved, not for what is being read.
        if (request.method !== 'GET') void trackWork(sent).catch(() => undefined);
        const answer = sent.catch((cause: unknown) => {
            // What `fetch` rejects with when there is no network.
            throw new TypeError(`The request could not be made: ${String(cause)}`, { cause });
        });
        return Promise.race([answer, whenAborted(request.signal)]);
    };
