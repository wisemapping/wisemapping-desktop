import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

const host = process.env.TAURI_DEV_HOST;

// Source-tree aliases for @wisemapping/* — the published UMD bundles use
// dynamic require() which Vite/ESM can't load. Mirrors what
// wisemapping-desktop does in its electron.vite.config.ts.
const FRONTEND = resolve(__dirname, '../wisemapping-frontend');

export default defineConfig({
    plugins: [react()],
    clearScreen: false,
    resolve: {
        alias: {
            '@wisemapping/web2d': resolve(FRONTEND, 'packages/web2d/src/index.ts'),
            '@wisemapping/mindplot/src': resolve(FRONTEND, 'packages/mindplot/src'),
            '@wisemapping/mindplot': resolve(FRONTEND, 'packages/mindplot/src/index.ts'),
            '@wisemapping/editor/src': resolve(FRONTEND, 'packages/editor/src'),
            '@wisemapping/editor': resolve(FRONTEND, 'packages/editor/src/index.ts'),
            // Pin a single instance of React + MUI so the editor source
            // doesn't pull a duplicate from frontend's node_modules.
            react: resolve(__dirname, 'node_modules/react'),
            'react-dom': resolve(__dirname, 'node_modules/react-dom'),
            '@mui/material': resolve(__dirname, 'node_modules/@mui/material'),
            '@mui/icons-material': resolve(__dirname, 'node_modules/@mui/icons-material'),
            '@emotion/react': resolve(__dirname, 'node_modules/@emotion/react'),
            '@emotion/styled': resolve(__dirname, 'node_modules/@emotion/styled'),
        },
    },
    server: {
        port: 5173,
        strictPort: true,
        host: host || false,
        hmr: host ? { protocol: 'ws', host, port: 5174 } : undefined,
        watch: { ignored: ['**/src-tauri/**'] },
    },
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    optimizeDeps: {
        include: [
            '@tauri-apps/plugin-http',
            '@tauri-apps/plugin-dialog',
            '@tauri-apps/plugin-opener',
            '@tauri-apps/plugin-os',
            '@tauri-apps/plugin-fs',
            '@tauri-apps/api',
        ],
    },
    build: {
        target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
        minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
        sourcemap: !!process.env.TAURI_ENV_DEBUG,
        outDir: 'dist',
    },
});
