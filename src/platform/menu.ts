import { invoke } from '@tauri-apps/api/core';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { saveBeforeLeaving } from './closing';
import { openExternal } from './links';

const HOME = '/c/maps/';

/** The options of the menu of the desktop, by their id (src-tauri/src/menu.rs). */
export const listenToMenu = (question: () => string): void => {
    const go = async (path: string): Promise<void> => {
        if (await saveBeforeLeaving(question)) window.location.assign(path);
    };
    const options: Record<string, () => unknown> = {
        new: () => go(`${HOME}?action=create`),
        import: () => go(`${HOME}?action=import`),
        maps: () => go(HOME),
        reload: () => go(window.location.pathname + window.location.search),
        print: () => invoke('print_page'),
        'learn-more': () => openExternal('https://www.wisemapping.com'),
        'report-problem': () => openExternal('https://github.com/wisemapping/wisemapping-desktop/issues'),
    };
    void getCurrentWebviewWindow().listen<string>('menu', async ({ payload }) => {
        try {
            await options[payload]?.();
        } catch (error) {
            console.error(`The option ${payload} of the menu failed`, error);
        }
    });
};
