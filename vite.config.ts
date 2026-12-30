import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fromFrontend } from './vite/frontend.ts';

const host = process.env['TAURI_DEV_HOST'];

export default defineConfig({
    plugins: [react(), ...fromFrontend()],
    clearScreen: false,
    server: {
        port: 5173,
        strictPort: true,
        host: host || false,
        ...(host && { hmr: { protocol: 'ws', host, port: 5174 } }),
        watch: { ignored: ['**/src-tauri/**'] },
        // The sources of wisemapping-frontend, and what they import.
        fs: { allow: ['..'] },
    },
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    build: {
        // The WebViews of the systems the app is for (see "minimumSystemVersion" in tauri.conf.json).
        target: process.env['TAURI_ENV_PLATFORM'] === 'windows' ? 'chrome111' : 'safari16.4',
        minify: !process.env['TAURI_ENV_DEBUG'],
        sourcemap: !!process.env['TAURI_ENV_DEBUG'],
        outDir: 'dist',
        // They are read from the disk: their size is not what a download would be.
        chunkSizeWarningLimit: 3000,
    },
    test: {
        environment: 'jsdom',
        include: ['test/unit/**/*.test.{ts,tsx}'],
        restoreMocks: true,
    },
});
