/// <reference types="vite/client" />

declare module '@wisemapping/editor' {
    export const Editor: any;
    export default Editor;
    export const useEditor: any;
    export type EditorRenderMode = 'desktop' | 'edition-owner' | 'showcase' | 'viewonly';
    export interface MapInfo {
        getId(): string;
        getTitle(): string;
        isStarred(): Promise<boolean>;
        setTitle(title: string): void;
        updateTitle(title: string): Promise<void>;
        getCreator(): string;
        isLocked(): boolean;
        getLockedMessage(): string;
        getZoom(): number;
    }
}

declare module '@wisemapping/mindplot' {
    export const PersistenceManager: any;
    export const RESTPersistenceManager: any;
    export const Designer: any;
    export const Mindmap: any;
}

declare module '@wisemapping/web2d';

interface ImportMetaEnv {
    readonly VITE_WISEMAPPING_API_URL?: string;
    readonly VITE_WISEMAPPING_WEB_URL?: string;
    readonly VITE_WISEMAPPING_USE_MOCK?: string;
    readonly VITE_GA_MEASUREMENT_ID?: string;
}
interface ImportMeta {
    readonly env: ImportMetaEnv;
}
