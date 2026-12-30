import { expect, MY_MAPS, test } from './fixtures';

test.beforeEach(({ app }) => app.signIn());

test('a new map is kept in the cloud, or on this device', async ({ app, page }) => {
    await app.createMap('For everybody');
    await expect(page).toHaveURL(/\/c\/maps\/(?!local~)/);
    await page.goto('/');

    await app.createMap('Only here', 'On this device');
    await expect(page).toHaveURL(/\/c\/maps\/local~/);
    await app.backToMaps();
    await app.section(MY_MAPS).click();
    await expect(app.map('Only here')).toBeVisible();
});

test('from a folder of this device, the dialog proposes the device', async ({ app, page }) => {
    await app.section(MY_MAPS).click();
    await app.newMap();
    await expect(app.dialog.getByRole('button', { name: 'On this device' })).toHaveAttribute('aria-pressed', 'true');
    await expect(app.dialog).toContainText('It works without a connection.');
    await app.dialog.getByRole('button', { name: 'Cloud' }).click();
    await expect(app.dialog).toContainText('It needs a connection.');
    await page.keyboard.press('Escape');
    await expect(app.dialog).toHaveCount(0);
});

test('without a connection, a map is created on this device and moved to the cloud later', async ({
    app,
    page,
    context,
}) => {
    await context.setOffline(true);
    await expect(page.getByRole('alert')).toContainText('The cloud can not be reached now.');
    await app.newMap();
    await expect(app.dialog.getByRole('button', { name: 'Cloud' })).toBeDisabled();
    await expect(app.dialog.getByRole('button', { name: 'On this device' })).toHaveAttribute('aria-pressed', 'true');
    await app.dialog.getByLabel('Name').fill('On the plane');
    // The pages are files of the app, but here they come from a server: the editor does not load.
    const editor = page.waitForEvent('requestfailed', (request) => /\/c\/maps\/local~/.test(request.url()));
    await app.dialog.getByRole('button', { name: 'Create' }).click();
    await editor;
    await context.setOffline(false);

    await page.goto('/');
    await app.section(MY_MAPS).click();
    await app.choose('On the plane', 'Move to the cloud');
    await expect(page.getByText('“On the plane” was moved.')).toBeVisible();
    await expect(app.maps).toHaveCount(0);
});

test('a map of the cloud is copied to this device', async ({ app, page }) => {
    const name = (await app.maps.first().getByRole('link').getAttribute('aria-label'))!;
    await app.choose(name, 'Save a copy on this device');
    await app.dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`There is a copy of “${name}” on this device.`)).toBeVisible();
    await app.section(MY_MAPS).click();
    await expect(app.map(name)).toBeVisible();
});

test('the menu of the desktop opens the dialogs', async ({ app, page }) => {
    await page.goto('/c/maps/?action=import');
    await expect(app.dialog).toContainText('Where to keep it');
    await expect(page).not.toHaveURL(/action/);
});

for (const option of ['Share', 'Info', 'History', 'Add Label', 'Export', 'Rename', 'Duplicate', 'Delete']) {
    test(`${option} opens its dialog`, async ({ app }) => {
        const own = app.maps.filter({ hasNot: app.page.getByLabel('Shared') }).first();
        await own.getByRole('button', { name: 'More Actions' }).click();
        await app.page.getByRole('menuitem', { name: option, exact: true }).click();
        await expect(app.dialog).toBeVisible();
        await expect(app.dialog.getByRole('button').first()).toBeVisible();
    });
}
