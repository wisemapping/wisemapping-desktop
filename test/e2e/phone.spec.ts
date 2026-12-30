import { expect, MY_MAPS, test } from './fixtures';

test('the sections, then the maps, then the editor, and back', async ({ app, page }) => {
    await app.signIn();
    await expect(app.maps).toHaveCount(0);
    await app.section('All').click();
    await expect(app.maps.first()).toBeVisible();
    await page.getByRole('button', { name: 'Back to the maps' }).click();
    await expect(app.section('All')).toBeVisible();

    await app.createMap('From the phone', 'On this device');
    await app.backToMaps();
    await app.section(MY_MAPS).click();
    await expect(app.map('From the phone')).toBeVisible();
    // Nothing goes out of the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
