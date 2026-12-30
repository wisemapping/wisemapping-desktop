import { expect, RELEASE_URL, test } from './fixtures';

test('the app says that there is a new version, until it is left for later', async ({ app, page }) => {
    await page.route(RELEASE_URL, (route) => route.fulfill({ json: { version: '99.1.0' } }));
    const message = page.getByRole('status').filter({ hasText: 'WiseMapping 99.1.0 is available' });
    await page.goto('/');
    await expect(message).toBeVisible();
    await expect(message.getByRole('link', { name: 'Download' })).toHaveAttribute(
        'href',
        'https://www.wisemapping.com/desktop',
    );
    await app.openAsGuest();
    await expect(message).toBeVisible();

    // Not while a map is edited.
    await app.createMap('Trip');
    await expect(message).toHaveCount(0);
    await app.backToMaps();
    await message.getByRole('button', { name: 'Later' }).click();
    await expect(message).toHaveCount(0);
    await page.reload();
    await expect(app.map('Trip')).toBeVisible();
    await expect(message).toHaveCount(0);
});
