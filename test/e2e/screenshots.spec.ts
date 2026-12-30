import { readFileSync } from 'node:fs';
import { devices } from '@playwright/test';
import { expect, MY_MAPS, test } from './fixtures';

// The images of the README: `yarn screenshots`.
test.skip(!process.env['SCREENSHOTS'], 'Only when they are asked for');
test.use({ deviceScaleFactor: 2, colorScheme: 'light' });

const image = (name: string) => ({ path: `docs/screenshots/${name}.png`, animations: 'disabled' as const });

/** The maps of the mock have only one topic. */
const SAMPLES = '../wisemapping-frontend/packages/editor/test/playground/map-render/samples';
const MAPS = {
    'Research plan': 'presentation-research',
    'Onboarding a new teammate': 'presentation-onboarding',
    'Welcome to WiseMapping': 'welcome-prism',
    'Product launch': 'presentation-launch',
};

test('desktop', async ({ app, page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Continue without an account' })).toBeVisible();
    await page.screenshot(image('login'));
    await app.signIn();
    await app.section(MY_MAPS).click();
    for (const [title, file] of Object.entries(MAPS)) {
        await page.getByRole('main').getByRole('button', { name: 'Import' }).first().click();
        await app.dialog.getByLabel('Choose').setInputFiles({
            name: `${title}.wxml`,
            mimeType: 'application/xml',
            buffer: readFileSync(`${SAMPLES}/${file}.wxml`),
        });
        await expect(app.dialog.getByLabel('Name')).toHaveValue(title);
        await app.dialog.getByRole('button', { name: 'Import' }).click();
        await app.expectEditor();
        await app.backToMaps();
        await expect(app.map(title).locator('img')).toBeVisible();
    }
    await expect(app.maps.locator('img')).toHaveCount(4);
    await page.screenshot(image('home'));
    await app.newMap();
    await app.dialog.getByLabel('Name').fill('Trip to Japan');
    await app.dialog.getByRole('button', { name: 'On this device' }).click();
    await page.screenshot(image('new-map'));
    await page.keyboard.press('Escape');
    await app.maps.first().getByRole('link').click();
    await app.expectEditor();
    await page.screenshot(image('editor'));
});

test.describe(() => {
    const { viewport, hasTouch, isMobile } = devices['iPhone 15'];
    test.use({ viewport, hasTouch, isMobile });
    test('phone', async ({ app, page }) => {
        await app.signIn();
        await expect(app.section('All')).toBeVisible();
        await page.screenshot(image('phone'));
    });
});
