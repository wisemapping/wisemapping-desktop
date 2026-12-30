import { getCurrentWindow } from '@tauri-apps/api/window';
import { platformKind } from './env';

/** The window is named after its page, as the tabs of a browser are. */
export const installTitle = (): void => {
    if (platformKind() !== 'desktop') return;
    const update = (): void => {
        const title = document.title.trim() || 'WiseMapping';
        getCurrentWindow()
            .setTitle(title)
            .catch((error: unknown) => console.error('The window could not be named', error));
    };
    new MutationObserver(update).observe(document.head, { childList: true, subtree: true, characterData: true });
    update();
};
