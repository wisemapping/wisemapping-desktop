import { openUrl } from '@tauri-apps/plugin-opener';
import { platformKind, WEB_URL } from './env';

/** Where a link goes: a page of this app, or another program. */
export type Destination = { kind: 'page'; path: string } | { kind: 'external'; url: string };

/** The pages of the web app that this one has too. The rest of them open in the browser. */
const PAGES = /^\/c\/(login|maps)(\/|$)/;

export const destinationOf = (href: string): Destination | undefined => {
    let url: URL;
    try {
        url = new URL(href, window.location.href);
    } catch {
        return undefined;
    }
    const isOwn = url.origin === window.location.origin && url.protocol === window.location.protocol;
    if (isOwn || (url.origin === new URL(WEB_URL).origin && PAGES.test(url.pathname))) {
        return { kind: 'page', path: `${url.pathname}${url.search}${url.hash}` };
    }
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)
        ? { kind: 'external', url: url.href }
        : undefined;
};

export const openExternal = (url: string): void => {
    openUrl(url).catch((error: unknown) => console.error('The link could not be opened', error));
};

let lastWindow = 0;

const openWindow = async (path: string): Promise<void> => {
    // A phone shows one page at a time.
    if (platformKind() === 'mobile') {
        window.location.assign(path);
        return;
    }
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    lastWindow += 1;
    const created = new WebviewWindow(`page-${Date.now()}-${lastWindow}`, {
        url: path,
        title: 'WiseMapping',
        width: 1100,
        height: 750,
        // Otherwise the page does not get what is dropped on it.
        dragDropEnabled: false,
    });
    void created.once('tauri://error', ({ payload }) => console.error('The window could not be opened', payload));
};

export const follow = (href: string): void => {
    const destination = destinationOf(href);
    if (destination?.kind === 'page') void openWindow(destination.path);
    else if (destination) openExternal(destination.url);
};

/**
 * `window.open`. The web app also opens an empty window at once and gives it its address later (to
 * print, once the map is saved): that window opens when the address is known.
 */
export const openLikeBrowser = (href?: string | URL): Window | null => {
    if (href) follow(String(href));
    const location = {
        set href(value: string) {
            follow(value);
        },
        assign: follow,
        replace: follow,
    };
    return { location, closed: false, focus: () => undefined, close: () => undefined } as unknown as Window;
};

/** The links that would open another tab, or take this window out of the app. */
export const onLinkClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || event.button > 1) return;
    const link = event.composedPath().find((node) => node instanceof Element && node.localName === 'a') as
        | HTMLAnchorElement
        | SVGAElement
        | undefined;
    const href = link?.getAttribute('href') ?? link?.getAttribute('xlink:href');
    if (!link || !href || link.hasAttribute('download')) return;

    const target = link.getAttribute('target');
    const opensAnother = (target && target !== '_self') || event.metaKey || event.ctrlKey || event.button === 1;
    if (opensAnother || destinationOf(href)?.kind !== 'page') {
        // Also what has no destination: the page of the app can not be replaced by it.
        event.preventDefault();
        follow(href);
    }
};
