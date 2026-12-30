import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';

/** The characters that some system does not take in the name of a file. */
export const fileNameOf = (name: string): string =>
    // eslint-disable-next-line no-control-regex
    name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'mindmap';

const saveAs = async (content: Promise<Response>, suggested: string): Promise<void> => {
    const bytes = new Uint8Array(await (await content).arrayBuffer());
    const name = fileNameOf(suggested);
    const extension = name.split('.').pop();
    const path = await save({
        defaultPath: name,
        ...(extension && { filters: [{ name: extension.toUpperCase(), extensions: [extension] }] }),
    });
    if (path) await writeFile(path, bytes);
};

/**
 * A WebView does not download: `<a download>` does nothing. The web app exports a map with one, that
 * it clicks and forgets, so its content is taken at once.
 */
export const installDownloads = (onError: (error: unknown) => void): void => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) {
            saveAs(fetch(this.href), this.download).catch(onError);
            return;
        }
        click.call(this);
    };
};
