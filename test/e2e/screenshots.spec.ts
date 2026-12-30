import { devices } from '@playwright/test';
import { expect, test } from './fixtures';

// The images of the README: `yarn screenshots`.
test.skip(!process.env['SCREENSHOTS'], 'Only when they are asked for');
test.use({ deviceScaleFactor: 2, colorScheme: 'light' });

const image = (name: string) => ({ path: `docs/screenshots/${name}.png`, animations: 'disabled' as const });

test('desktop', async ({ app, page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Continue without an account' })).toBeVisible();
    await page.screenshot(image('login'));
    await app.signIn();
    await expect(app.maps.first()).toBeVisible();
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
