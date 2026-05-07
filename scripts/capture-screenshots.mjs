// Captures the README screenshots by walking the app via Playwright.
// Requires `VITE_WISEMAPPING_USE_MOCK=true yarn dev` already running on
// http://localhost:5173/. Output: docs/screenshots/*.png.

import { chromium } from 'playwright';
import { mkdir } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '..', 'docs', 'screenshots');

async function main() {
    await mkdir(OUT, { recursive: true });

    // Use the system Google Chrome — playwright's bundled headless-shell
    // version mismatch can stall on first run. Chrome is installed via
    // /Applications/Google Chrome.app.
    const browser = await chromium.launch({ channel: 'chrome' });
    const context = await browser.newContext({
        viewport: { width: 1280, height: 820 },
        colorScheme: 'dark',
        deviceScaleFactor: 2,
    });
    // Reset state — make sure we start at a clean login (no leftover guest mode).
    await context.addInitScript(() => {
        try {
            localStorage.removeItem('wisemapping.jwt');
            localStorage.removeItem('wisemapping.guest');
            localStorage.removeItem('wisemapping.localFolders');
        } catch {}
    });

    const page = await context.newPage();
    page.on('pageerror', (err) => console.error('[page]', err.message));
    page.on('console', (msg) => {
        if (msg.type() === 'error') console.error('[console]', msg.text());
    });

    console.log('→ 01-login.png');
    await page.goto('http://localhost:5173/');
    await page.waitForSelector('text=WiseMapping');
    await page.waitForSelector('text=Continue without account');
    await page.screenshot({ path: `${OUT}/01-login.png`, fullPage: false });

    console.log('→ Logging in (mock accepts anything)…');
    await page.fill('input[type=email]', 'demo@wisemapping.test');
    await page.fill('input[type=password]', 'demo');
    await page.click('button[type=submit]:has-text("Sign in")');
    await page.waitForSelector('text=All Maps', { timeout: 10_000 });
    // Mock seeds with one cloud map; wait briefly for the grid to render.
    await page.waitForTimeout(600);

    console.log('→ 02-home-cloud.png');
    await page.screenshot({ path: `${OUT}/02-home-cloud.png`, fullPage: false });

    console.log('→ 03-home-local.png (click the seeded "My Maps" folder)…');
    await page.locator('[class*="MuiListItemButton"]').filter({ hasText: 'My Maps' }).first().click();
    await page.waitForTimeout(400);
    // Hide any "Failed to load local maps" alert that would only appear in
    // browser-mode (no Tauri fs available). We're shooting an idealized
    // shot; the real Tauri build doesn't see this error.
    await page.evaluate(() => {
        document.querySelectorAll('p').forEach((el) => {
            if (el.textContent && el.textContent.startsWith('Failed to load local maps')) {
                el.style.visibility = 'hidden';
            }
        });
    });
    await page.screenshot({ path: `${OUT}/03-home-local.png`, fullPage: false });

    console.log('→ Switching to All Maps before opening dialog (avoid fs error backdrop)…');
    await page.locator('[class*="MuiListItemButton"]').filter({ hasText: 'All Maps' }).first().click();
    await page.waitForTimeout(300);

    console.log('→ 04-create-dialog.png');
    await page.getByRole('button', { name: /new mindmap/i }).click();
    await page.waitForSelector('text=Create new mindmap');
    // The dialog defaults to local-off when invoked from a cloud section.
    // Tick the "Save locally" checkbox so the folder Select appears in the shot.
    await page.locator('input[type=checkbox]').first().check();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${OUT}/04-create-dialog.png`, fullPage: false });
    await page.click('button:has-text("Cancel")');
    await page.waitForTimeout(200);

    console.log('→ 05-editor.png');
    // The mock seeds a "Welcome" cloud map; click its card.
    const welcomeCard = page.locator('text=Welcome').first();
    if (await welcomeCard.count()) {
        await welcomeCard.click();
        // Editor has its own loading state; give the SVG canvas a moment.
        await page.waitForTimeout(2500);
    }
    await page.screenshot({ path: `${OUT}/05-editor.png`, fullPage: false });

    console.log('→ 07-drill-down-phone.png');
    await context.close();
    const phoneCtx = await browser.newContext({
        viewport: { width: 414, height: 896 },
        colorScheme: 'dark',
        deviceScaleFactor: 2,
    });
    await phoneCtx.addInitScript(() => {
        try {
            // Keep the user logged in for the phone shot — set a mock token.
            localStorage.setItem('wisemapping.jwt', 'mock-jwt-token');
        } catch {}
    });
    const phone = await phoneCtx.newPage();
    phone.on('pageerror', (err) => console.error('[phone]', err.message));
    await phone.goto('http://localhost:5173/');
    await phone.waitForSelector('text=Boards', { timeout: 10_000 });
    await phone.waitForTimeout(500);
    await phone.screenshot({ path: `${OUT}/07-drill-down-phone.png`, fullPage: false });
    await phoneCtx.close();

    await browser.close();
    console.log('✓ Done. Screenshots written to', OUT);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
