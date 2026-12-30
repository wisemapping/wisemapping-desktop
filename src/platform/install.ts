/**
 * What a browser gives to the web app and a WebView does not. Imported before anything else: the
 * modules of the web app may keep `fetch` as they load.
 */
import axios from 'axios';
import { API_URL, IN_APP } from './env';
import { createNativeFetch } from './nativeFetch';
import { NativeWebSocket } from './NativeWebSocket';
import { onLinkClick, openLikeBrowser } from './links';

if (IN_APP) {
    window.fetch = createNativeFetch(window.fetch.bind(window));
    // Its default is XMLHttpRequest.
    axios.defaults.adapter = 'fetch';

    const apiSocket = `${API_URL.replace(/^http/, 'ws')}/`;
    window.WebSocket = new Proxy(window.WebSocket, {
        construct: (Browser, args: ConstructorParameters<typeof WebSocket>) =>
            String(args[0]).startsWith(apiSocket) ? new NativeWebSocket(...args) : new Browser(...args),
    });

    window.open = openLikeBrowser;
    document.addEventListener('click', onLinkClick);
    document.addEventListener('auxclick', onLinkClick);
}
