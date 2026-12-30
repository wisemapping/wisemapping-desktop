import { expect, MY_MAPS, test } from './fixtures';

test.describe('the maps of this device', () => {
    test.beforeEach(({ app }) => app.openAsGuest());

    test('are created, edited, and still there after closing the app', async ({ app, page }) => {
        await app.createMap('Trip to Japan');
        // The new one is selected: what is typed is its text.
        await page.keyboard.press('Tab');
        await page.keyboard.type('Kyoto');
        await page.keyboard.press('Enter');
        await expect(app.canvas).toContainText('Kyoto');
        await app.backToMaps();
        await expect(app.map('Trip to Japan')).toBeVisible();

        await app.map('Trip to Japan').getByRole('link').click();
        await app.expectEditor();
        await expect(app.canvas).toContainText('Trip to Japan');
        await expect(app.canvas).toContainText('Kyoto');
    });

    test('show a picture of what they have', async ({ app, page }) => {
        const picture = app.map('Trip').locator('img');
        const drawn = async () => decodeURIComponent((await picture.getAttribute('src')) ?? '');
        await app.createMap('Trip');
        await app.backToMaps();
        await expect.poll(drawn).toContain('Trip');
        expect(await drawn()).not.toContain('Kyoto');
        expect(await picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

        await app.map('Trip').getByRole('link').click();
        await app.expectEditor();
        await page.keyboard.press('Tab');
        await page.keyboard.type('Kyoto');
        await page.keyboard.press('Enter');
        await expect(app.canvas).toContainText('Kyoto');
        await app.backToMaps();
        await expect.poll(drawn).toContain('Kyoto');

        await page.getByRole('button', { name: 'List' }).click();
        await expect.poll(drawn).toContain('Kyoto');
    });

    test('are renamed, starred, duplicated and deleted', async ({ app, page }) => {
        await app.createMap('First');
        await app.backToMaps();

        await app.choose('First', 'Rename');
        // The dialog reads the map first, and what is typed before is lost.
        await expect(app.dialog.getByLabel('Name')).toHaveValue('First');
        await app.dialog.getByLabel('Name').fill('Renamed');
        await app.dialog.getByRole('button', { name: 'Rename' }).click();
        await expect(app.map('Renamed')).toBeVisible();

        const star = app.map('Renamed').getByRole('button', { name: 'Starred' });
        await star.click();
        await expect(star).toHaveAttribute('aria-pressed', 'true');
        await page.reload();
        await expect(star).toHaveAttribute('aria-pressed', 'true');

        // Without the copy that the last dialog kept of the map: the web app replaces it while one types.
        await page.reload();
        await app.choose('Renamed', 'Duplicate');
        await expect(app.dialog.getByLabel('Name')).toHaveValue(/Renamed/);
        await app.dialog.getByLabel('Name').fill('Copied');
        await app.dialog.getByRole('button', { name: 'Duplicate' }).click();
        await app.expectEditor();
        await app.backToMaps();
        await expect(app.maps).toHaveCount(2);

        await app.choose('Copied', 'Delete');
        await app.dialog.getByRole('button', { name: 'Delete' }).click();
        await expect(app.maps).toHaveCount(1);
        await page.reload();
        await expect(app.maps).toHaveText([/Renamed/]);
    });

    test('are kept in folders', async ({ app, page }) => {
        await app.createMap('Report');
        await app.backToMaps();
        await page.getByRole('button', { name: 'New folder' }).click();
        await app.dialog.getByLabel('Folder name').fill('Work');
        await app.dialog.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work');
        await expect(page.getByText('There are no maps here yet.')).toBeVisible();

        await app.section(MY_MAPS).click();
        await app.choose('Report', 'Move to another folder');
        await app.dialog.getByRole('button', { name: 'Move' }).click();
        await expect(app.maps).toHaveCount(0);
        await app.section('Work').click();
        await expect(app.map('Report')).toBeVisible();

        await page.getByRole('button', { name: 'Options of the folder Work' }).click();
        await page.getByRole('menuitem', { name: 'Delete folder' }).click();
        await expect(app.dialog).toContainText('the map in it will be deleted');
        await app.dialog.getByRole('button', { name: 'Delete' }).click();
        await expect(app.section('Work')).toHaveCount(0);
    });

    test('come from the file of another application, and go to one', async ({ app, page }) => {
        await page.getByRole('main').getByRole('button', { name: 'Import' }).first().click();
        await app.dialog.getByLabel('Choose').setInputFiles({
            name: 'Garden.mm',
            mimeType: 'application/xml',
            buffer: Buffer.from(
                '<map version="1.0.1"><node TEXT="Garden"><node TEXT="Tomatoes" POSITION="right"/></node></map>',
            ),
        });
        await expect(app.dialog.getByLabel('Name')).toHaveValue('Garden');
        await app.dialog.getByRole('button', { name: 'Import' }).click();
        await app.expectEditor();
        await expect(app.canvas).toContainText('Tomatoes');
        await app.backToMaps();

        await app.choose('Garden', 'Export');
        const download = page.waitForEvent('download');
        await app.dialog.getByRole('button', { name: 'Export' }).click();
        expect((await download).suggestedFilename()).toContain('Garden');
    });

    test('are searched, and a file that is not a map is refused', async ({ app, page }) => {
        await app.createMap('Alpha');
        await app.backToMaps();
        await page.getByRole('searchbox').fill('beta');
        await expect(page.getByText('No matching mindmap found')).toBeVisible();
        await page.getByRole('searchbox').fill('ALP');
        await expect(app.maps).toHaveCount(1);

        await page.getByRole('main').getByRole('button', { name: 'Import' }).click();
        await app.dialog.getByLabel('Choose').setInputFiles({
            name: 'photo.mm',
            mimeType: 'application/xml',
            buffer: Buffer.from('not a map'),
        });
        await app.dialog.getByRole('button', { name: 'Import' }).click();
        await expect(app.dialog.getByRole('alert')).toBeVisible();
    });
});

for (const colorScheme of ['light', 'dark'] as const) {
    test(`looks ${colorScheme} when the system does, until the user chooses`, async ({ app, page }) => {
        const scheme = () => page.evaluate(() => document.documentElement.style.colorScheme);
        await page.emulateMedia({ colorScheme });
        await app.openAsGuest();
        expect(await scheme()).toBe(colorScheme);
        await page.getByRole('button', { name: 'Toggle Theme' }).click();
        await expect.poll(scheme).not.toBe(colorScheme);
        await page.reload();
        await expect.poll(scheme).not.toBe(colorScheme);
    });
}
