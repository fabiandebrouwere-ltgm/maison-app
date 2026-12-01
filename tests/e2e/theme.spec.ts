// Thème : Automatique, Clair, Sombre, Cyberpunk (Réglages → Apparence).
import type { Page } from '@playwright/test';
import { expect, settle, test } from './fixtures.ts';

const html = (page: Page) => page.locator('html');
async function choose(page: Page, theme: string) {
  await page.click('#open-settings');
  await settle(page);
  await page.click(`label:has(#theme-${theme})`);
}

test.describe('thème', () => {
  test('Cyberpunk : appliqué tout de suite, toujours sombre, gardé au lancement suivant', async ({ signedIn: page, cspViolations }) => {
    await choose(page, 'cyber');
    await expect(html(page)).toHaveAttribute('data-theme', 'cyber');
    await expect(html(page)).toHaveAttribute('data-scheme', 'dark');
    await expect(page.locator('#theme-cyber')).toBeChecked();
    await expect(page.locator('meta[name=theme-color]').first()).toHaveAttribute('content', '#07040f');
    expect(await page.evaluate(() => localStorage.getItem('maison.theme'))).toBe('cyber');
    // Image de fond chargée depuis l'app elle-même (politique de sécurité respectée).
    const bg = await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
    expect(bg).toContain('cyber-city');

    await page.goto('./');
    await expect(html(page)).toHaveAttribute('data-theme', 'cyber');
    expect(cspViolations).toEqual([]);
  });

  test('Automatique suit le réglage de l\'iPhone, en direct', async ({ page, gh }) => {
    void gh;
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name=theme-color]').first()).toHaveAttribute('content', '#f2f2f7');
  });

  test('Clair forcé même quand l\'iPhone est en sombre ; Automatique efface le choix', async ({ page, gh }) => {
    void gh;
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./');
    await expect(page.locator('#hero .ring')).toBeVisible();
    await choose(page, 'light');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(242, 242, 247)');
    await page.click('label:has(#theme-auto)');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('maison.theme'))).toBeNull();
  });
});
