import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { finishBrowserSignIn, isSignInLink } from './browserSignIn';
import { signInWithToken } from './session';

/** The links that the browser opens this app with, once the user signed in there. */
export const listenToSignInLinks = (onFailure: () => void): void => {
    // All the windows are told, and they share the session.
    if (getCurrentWindow().label !== 'main') return;

    const receive = async (links: string[] | null): Promise<void> => {
        for (const link of links?.filter(isSignInLink) ?? []) {
            try {
                const token = await finishBrowserSignIn(link);
                // The login page goes on by itself. An editor with unsaved changes stays.
                if (token) signInWithToken(token);
            } catch (error) {
                console.error('The sign-in of the browser could not be read', error);
                onFailure();
            }
        }
    };
    void onOpenUrl(receive);
    void getCurrent().then(receive);
};
