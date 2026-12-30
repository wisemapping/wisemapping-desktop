/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_WISEMAPPING_API_URL?: string;
    readonly VITE_WISEMAPPING_WEB_URL?: string;
    readonly VITE_WISEMAPPING_USE_MOCK?: string;
    readonly VITE_GA_MEASUREMENT_ID?: string;
}
interface ImportMeta {
    readonly env: ImportMetaEnv;
}
