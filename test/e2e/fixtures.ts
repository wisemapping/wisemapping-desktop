import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** The first folder of this device. */
export const MY_MAPS = 'My Maps';

export class App {
    constructor(readonly page: Page) {}

    /** With the maps of this device only. */
    async openAsGuest(): Promise<void> {
        await this.page.goto('/');
        await this.page.getByRole('button', { name: 'Continue without an account' }).click();
        await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    async signIn(): Promise<void> {
        await this.page.goto('/');
        await this.page.getByLabel('Email').fill('someone@example.com');
        await this.page.getByLabel('Password').fill('secret');
        await this.page.getByRole('button', { name: 'Sign In', exact: true }).click();
        await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    section(name: string): Locator {
        return this.page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${name} ?\\d+$`) });
    }

    /** Those of the list that is open. */
    get maps(): Locator {
        return this.page
            .getByRole('main')
            .getByRole('listitem')
            .filter({ has: this.page.locator('a') });
    }

    map(title: string): Locator {
        return this.maps.filter({ hasText: title });
    }

    get dialog(): Locator {
        return this.page.getByRole('dialog');
    }

    get canvas(): Locator {
        return this.page.locator('mindplot-component');
    }

    async newMap(): Promise<void> {
        await this.page.getByRole('button', { name: 'New map' }).click();
        await expect(this.dialog).toBeVisible();
    }

    /** Leaves the editor open on it. Without `where`, where the dialog proposes. */
    async createMap(title: string, where?: 'Cloud' | 'On this device'): Promise<void> {
        await this.newMap();
        await this.dialog.getByLabel('Name').fill(title);
        if (where) await this.dialog.getByRole('button', { name: where }).click();
        await this.dialog.getByRole('button', { name: 'Create' }).click();
        await this.expectEditor();
    }

    async expectEditor(): Promise<void> {
        await expect(this.page).toHaveURL(/\/c\/maps\/[^/]+\/edit/);
        await expect(this.canvas).toBeVisible();
        await expect(this.canvas.locator('[test-id]').first()).toBeAttached();
    }

    async backToMaps(): Promise<void> {
        // The app bar of the editor has it too, but here what the user leaves with is not what is tested.
        await this.page.goBack();
        await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    async choose(title: string, option: string): Promise<void> {
        await this.map(title).getByRole('button', { name: 'More Actions' }).click();
        await this.page.getByRole('menuitem', { name: option, exact: true }).click();
    }
}

export const RELEASE_URL = 'https://www.wisemapping.com/api/desktop-release';

/** What the pages log on purpose. */
const ALLOWED = [/Failed to load resource/, /Service using mock client/, /Secure XML parsing failed/];

export const test = base.extend<{ app: App; problems: string[] }>({
    problems: [
        async ({ page }, use) => {
            const problems: string[] = [];
            page.on('pageerror', (error) => problems.push(String(error)));
            page.on('console', (message) => {
                const text = message.text();
                if (['error', 'warning'].includes(message.type()) && !ALLOWED.some((allowed) => allowed.test(text))) {
                    problems.push(text);
                }
            });
            await use(problems);
            expect(problems, 'the console of the page').toEqual([]);
        },
        { auto: true },
    ],
    app: async ({ page }, use) => {
        // The site is not asked in the tests. Without a new version, unless one of them says so.
        await page.route(RELEASE_URL, (route) => route.fulfill({ json: { version: '0.0.1' } }));
        await use(new App(page));
    },
});

export { expect };
