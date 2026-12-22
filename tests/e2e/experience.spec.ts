// Expérience « app » : écran de démarrage, gestes, dernier onglet, claviers.
import type { Locator, Page } from '@playwright/test';
import { expect, settle, test } from './fixtures.ts';

/** Glissé horizontal sur un élément, de `from` à `to` (fractions de sa largeur). */
async function swipe(page: Page, el: Locator, from: number, to: number) {
  const box = (await el.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * from, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to, y, { steps: 8 });
  await page.mouse.up();
}

test.describe('lancement', () => {
  test('écrans de lancement iOS déclarés, écran de démarrage retiré', async ({ signedIn: page }) => {
    const links = page.locator('link[rel=apple-touch-startup-image]');
    await expect(links).toHaveCount(24);
    await expect(links.first()).toHaveAttribute('media', /prefers-color-scheme: dark/);
    const href = await links.first().getAttribute('href');
    expect((await page.request.get(href!)).status()).toBe(200);
    await expect(page.locator('#boot')).toHaveCount(0);
  });

  test('l\'écran de démarrage ne bloque pas les touchers', async ({ page, gh }) => {
    void gh;
    await page.goto('./');
    await page.fill('#token', 'good');
    await page.click('#setup-form button[type=submit]');
    await expect(page.locator('#large-title')).toHaveText('Maison');
  });
});

test.describe('onglets', () => {
  test('balayer le contenu change d\'onglet, sans boucler', async ({ signedIn: page }) => {
    await swipe(page, page.locator('#hero'), 0.9, 0.1);
    await expect(page.locator('#large-title')).toHaveText('Piscine');
    await expect(page.locator('#view-piscine')).toHaveClass(/from-right/);
    await swipe(page, page.locator('#view-piscine .section-header >> nth=0'), 0.1, 0.9);
    await expect(page.locator('#large-title')).toHaveText('Maison');
    await swipe(page, page.locator('#hero'), 0.1, 0.9);
    await settle(page, 200);
    await expect(page.locator('#large-title')).toHaveText('Maison');
  });

  test('un petit glissement ne change rien', async ({ signedIn: page }) => {
    await swipe(page, page.locator('#hero'), 0.6, 0.45);
    await settle(page, 200);
    await expect(page.locator('#large-title')).toHaveText('Maison');
  });

  test('toucher l\'onglet affiché remonte en haut', async ({ signedIn: page }) => {
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.click('.tab[data-tab=maison]');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('chaque onglet garde sa position ; un raccourci ouvre en haut', async ({ signedIn: page }) => {
    const y = () => page.evaluate(() => Math.round(window.scrollY));
    await page.click('.tab[data-tab=piscine]');
    await page.evaluate(() => window.scrollTo(0, 300));
    await page.click('.tab[data-tab=stats]');
    await expect(page.locator('#large-title')).toHaveText('Statistiques');
    expect(await y()).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 120));
    await page.click('.tab[data-tab=piscine]');
    await expect(page.locator('#large-title')).toHaveText('Piscine');
    expect(await y()).toBe(300);
    await page.click('#time-week');
    await expect(page.locator('#pool-time')).toBeVisible();
    expect(await y()).toBe(0);
  });

  test('l\'app rouvre le dernier onglet ; un lien garde la priorité', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=repas]');
    await expect(page.locator('#large-title')).toHaveText('Repas');
    await page.goto('./');
    await expect(page.locator('#large-title')).toHaveText('Repas');
    await page.goto('./#stats');
    await expect(page.locator('#large-title')).toHaveText('Statistiques');
  });
});

test.describe('balayer une ligne pour « Fait »', () => {
  test('tâche de la maison : faite aujourd\'hui, annulable, sans ouvrir la feuille', async ({ signedIn: page, gh }) => {
    await swipe(page, page.locator('#list [data-key="chaussures-run"] .swipe-content'), 0.9, 0.2);
    await expect(page.locator('#toast-text')).toHaveText('Chaussures de run : fait. Prochaine fois le 28 sept. 2027.');
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    const t = gh.putsFor('tasks.json')[0]!.data.tasks.find((x: any) => x.id === 'chaussures-run');
    expect(t).toMatchObject({ lastDone: '2026-11-28', due: '2027-09-28' });
    await page.click('#toast-action');
    await expect(page.locator('#toast-text')).toHaveText('Chaussures de run : annulé.');
  });

  test('glissement trop court : la ligne revient, rien n\'est enregistré', async ({ signedIn: page, gh }) => {
    await swipe(page, page.locator('#list [data-key="chaussures-run"] .swipe-content'), 0.6, 0.45);
    await settle(page);
    expect(gh.puts).toHaveLength(0);
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
  });

  test('vers la droite sur une ligne : onglet précédent, pas « Fait »', async ({ signedIn: page, gh }) => {
    await page.click('.tab[data-tab=piscine]');
    await swipe(page, page.locator('.pool-tasks [data-task=pompe] .swipe-content'), 0.1, 0.9);
    await expect(page.locator('#large-title')).toHaveText('Maison');
    expect(gh.puts).toHaveLength(0);
  });

  test('tâche de la piscine : faite aujourd\'hui', async ({ signedIn: page, gh }) => {
    await page.click('.tab[data-tab=piscine]');
    await swipe(page, page.locator('.pool-tasks [data-task=pompe] .swipe-content'), 0.9, 0.2);
    await expect(page.locator('#toast-text')).toHaveText('Couper la pompe : fait.');
    await expect.poll(() => gh.putsFor('pool.json').length).toBe(1);
    expect(gh.putsFor('pool.json')[0]!.data.done.pompe).toBe('2026-11-28');
  });

  test('le relevé ne se balaie pas : il faut saisir la température', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=piscine]');
    await expect(page.locator('.pool-tasks [data-task=releve]')).not.toHaveClass(/swipe-row/);
  });
});

test('sélecteur : le curseur glisse vers le choix', async ({ signedIn: page }) => {
  await page.click('.tab[data-tab=stats]');
  const thumb = page.locator('#period .seg-thumb');
  expect(await thumb.evaluate((e) => getComputedStyle(e).transitionProperty)).toBe('transform');
});

test.describe('feuilles', () => {
  /** Glissé tactile réel (protocole Chrome) : passe par la reconnaissance de gestes du navigateur. */
  async function drag(page: Page, x: number, y: number, dy: number, release = true) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: string, py?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: py === undefined ? [] : [{ x, y: py }] } as never);
    await send('touchStart', y);
    for (let i = 1; i <= 10; i++) { await send('touchMove', y + (dy * i) / 10); await page.waitForTimeout(16); }
    if (release) await send('touchEnd');
    return () => send('touchEnd');
  }

  test('glisser le contenu vers le bas ferme la feuille, sans toucher le bouton de départ', async ({ signedIn: page, gh }) => {
    await page.click('#hero [data-open]');
    await settle(page, 600);
    await expect(page.locator('html')).toHaveClass(/receded/);
    const b = (await page.locator('#sheet-done').boundingBox())!;
    const x = b.x + b.width / 2; const y = b.y + b.height / 2;
    // Petit geste : la feuille revient.
    await drag(page, x, y, 40);
    await settle(page);
    await expect(page.locator('#task-sheet')).toHaveAttribute('open', '');
    // En cours de geste : le fond suit le doigt.
    const release = await drag(page, x, y - 200, 220, false);
    expect(await page.evaluate(() => Number(document.documentElement.style.getPropertyValue('--sheet-p')))).toBeGreaterThan(0.2);
    await release();
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    await expect(page.locator('html')).not.toHaveClass(/receded|locked|sheet-drag/);
    expect(gh.puts).toHaveLength(0);
  });

  test('l\'écran recule autour de son centre, même défilé', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=piscine]');
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect(page.locator('#navbar')).toHaveClass(/show/);
    await settle(page);
    const box = (sel: string) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, y: r.y, w: r.width }; });
    const before = { nav: await box('#navbar'), tabs: await box('#tabbar') };
    await page.click('#navbar button');
    await settle(page, 700);
    const after = { nav: await box('#navbar'), tabs: await box('#tabbar') };
    for (const k of ['nav', 'tabs'] as const) {
      expect(after[k].w / before[k].w).toBeCloseTo(0.95, 2);
      expect(Math.abs(after[k].cx - before[k].cx)).toBeLessThan(1);
      expect(Math.abs(after[k].y - (422 + (before[k].y - 422) * 0.95))).toBeLessThan(1);
    }
  });
});

test('claviers : touche « OK » pour les saisies chiffrées', async ({ signedIn: page }) => {
  await page.click('.tab[data-tab=piscine]');
  await page.click('#add-reading');
  await expect(page.locator('#reading-value')).toHaveAttribute('enterkeyhint', 'done');
});
