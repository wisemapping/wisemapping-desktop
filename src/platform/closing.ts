import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask } from '@tauri-apps/plugin-dialog';
import { whenWorkEnds } from './pendingWork';

const LONGEST_WAIT_MS = 8000;

/** Asks the page whether it can go, as a browser does. The editor saves what is pending then. */
const canLeave = (): boolean => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

/** Whether the map is saved, or the user leaves it anyway. */
export const saveBeforeLeaving = async (question: () => string): Promise<boolean> => {
    canLeave();
    await whenWorkEnds(LONGEST_WAIT_MS);
    return canLeave() || ask(question(), { kind: 'warning' });
};

/** A WebView closes without telling the page: the last seconds of editing would be lost. */
export const installClosing = (question: () => string): void => {
    let closing = false;
    void getCurrentWindow().onCloseRequested(async (event) => {
        event.preventDefault();
        if (closing) return;
        closing = true;
        try {
            if (await saveBeforeLeaving(question)) await getCurrentWindow().destroy();
        } finally {
            closing = false;
        }
    });
};
