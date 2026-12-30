import { defineConfig, devices } from '@playwright/test';

const port = 4173;
const baseURL = `http://127.0.0.1:${port}`;
const isCi = Boolean(process.env['CI']);

/**
 * The pages of the app in a browser: the cloud is the mock of the web app, and the files of the maps
 * are in the storage of the browser. What only the app has (its shell) is tested in Rust.
 */
export default defineConfig({
    testDir: 'test/e2e',
    fullyParallel: true,
    forbidOnly: isCi,
    retries: isCi ? 2 : 0,
    timeout: 20_000,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: { baseURL, channel: 'chrome', locale: 'en-US', trace: 'on-first-retry', actionTimeout: 5_000 },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1200, height: 800 } }, testIgnore: '**/phone.spec.ts' },
        {
            name: 'phone',
            // Its WebView is not Chrome, but the size and the touch are those of a phone.
            use: { ...devices['iPhone 15'], defaultBrowserType: 'chromium', channel: 'chrome' },
            testMatch: '**/phone.spec.ts',
        },
    ],
    webServer: {
        // React's development bundle, for its warnings to get to the console.
        command: `NODE_ENV=development yarn -s vite build --mode development --outDir dist-e2e --logLevel warn && yarn -s vite preview --outDir dist-e2e --port ${port} --host 127.0.0.1 --strictPort`,
        env: { VITE_WISEMAPPING_USE_MOCK: 'true' },
        url: baseURL,
        reuseExistingServer: false,
        timeout: 180_000,
    },
});
