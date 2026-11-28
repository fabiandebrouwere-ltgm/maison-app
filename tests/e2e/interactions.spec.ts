import { expect, settle, test } from './fixtures.ts';

test.describe('feuilles et gestes', () => {
  test('ouverture, verrouillage du défilement, fermeture animée', async ({ signedIn: page }) => {
    await page.click('#list .row-link >> nth=0');
    await settle(page);
    await expect(page.locator('#task-sheet')).toHaveAttribute('open', '');
    expect(await page.evaluate(() => document.documentElement.classList.contains('locked'))).toBe(true);

    await page.click('#task-form button[value=cancel]');
    await expect(page.locator('#task-sheet')).toHaveClass(/closing/);
    await settle(page);
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    expect(await page.evaluate(() => document.documentElement.classList.contains('locked'))).toBe(false);
  });

  test('Échap ferme la feuille sans rien enregistrer', async ({ signedIn: page, gh }) => {
    await page.click('#list .row-link >> nth=0');
    await settle(page);
    await page.keyboard.press('Escape');
    await settle(page);
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    expect(gh.puts).toHaveLength(0);
  });

  test('glisser vers le bas ferme, un petit glissement non', async ({ signedIn: page }) => {
    await page.click('#list .row-link >> nth=0');
    await settle(page);
    const box = (await page.locator('#task-sheet .grabber').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 6 });
    await page.mouse.up();
    await settle(page, 350);
    await expect(page.locator('#task-sheet')).toHaveAttribute('open', '');

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 200, { steps: 8 });
    await page.mouse.up();
    await settle(page);
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
  });

  test('curseur du contrôle segmenté', async ({ signedIn: page }) => {
    await page.click('#list .row-link >> nth=0');
    await settle(page);
    await page.click('#task-sheet .segmented input[value=other]');
    await expect(page.locator('#task-sheet .segmented')).toHaveAttribute('style', /--i: ?2/);
    await expect(page.locator('#other-date')).toBeVisible();
  });

  test("l'anneau ne se rejoue ni à l'actualisation ni au retour sur l'onglet", async ({ signedIn: page }) => {
    await page.waitForTimeout(900);
    const running = () => page.locator('.hero .bar').evaluate((b: SVGElement) => b.getAnimations().length);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(100);
    expect(await running()).toBe(0);
    await page.click('.tab[data-tab=stats]');
    await page.click('.tab[data-tab=maison]');
    await page.waitForTimeout(100);
    expect(await running()).toBe(0);
  });

  test('barre compacte et réglages au défilement', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 390, height: 560 });
    await page.evaluate(() => window.scrollTo(0, 300));
    await expect(page.locator('#navbar')).toHaveClass(/show/);
    await page.click('#navbar button');
    await settle(page);
    await expect(page.locator('#settings-sheet')).toHaveAttribute('open', '');
  });

  test('tirer pour actualiser relit les données', async ({ signedIn: page }) => {
    let reads = 0;
    page.on('request', (r) => { if (r.url().includes('tasks.json') && r.method() === 'GET') reads++; });
    await page.evaluate(() => {
      const fire = (type: string, y: number) => {
        const t = new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: y });
        window.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true }));
      };
      fire('touchstart', 300);
      for (let i = 1; i <= 10; i++) fire('touchmove', 300 + i * 22);
      fire('touchend', 520);
    });
    await expect.poll(() => reads).toBeGreaterThan(0);
  });
});

test.describe('notifications', () => {
  test('réglages : aucun appareil enregistré, le test est refusé localement', async ({ signedIn: page, gh }) => {
    await page.click('#open-settings');
    await settle(page);
    await expect(page.locator('#subs-count')).toHaveText('0');
    await page.click('#test-notif');
    await expect(page.locator('#toast-text')).toHaveText("Aucun appareil enregistré : active d'abord les notifications.");
    expect(gh.dispatches).toHaveLength(0);
  });

  test('avec un appareil enregistré, le test déclenche le workflow', async ({ page, gh }) => {
    gh.files['subscriptions.json'] = [{ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' }, device: 'iPhone' }];
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./');
    await page.click('#open-settings');
    await settle(page);
    await expect(page.locator('#subs-count')).toHaveText('1');
    await page.click('#test-notif');
    await expect(page.locator('#toast-text')).toContainText('Test envoyé');
    expect(gh.dispatches).toEqual([{ ref: 'main', inputs: { test: 'true' } }]);
  });
});

test.describe("barre d'onglets en verre", () => {
  test("la lentille suit l'onglet actif", async ({ signedIn: page }) => {
    const lens = page.locator('.tab-lens');
    await expect(lens).toHaveAttribute('style', /--i: ?0/);
    await page.click('.tab[data-tab=stats]');
    await expect(lens).toHaveAttribute('style', /--i: ?2/);
    await page.click('.tab[data-tab=repas]');
    await expect(lens).toHaveAttribute('style', /--i: ?1/);
    await expect(page.locator('.tab[data-tab=repas]')).toHaveAttribute('aria-current', 'page');
  });

  test('la barre flottante ne masque pas le bas de la page', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=stats]');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    const lastBottom = await page.locator('#coverage').evaluate((el) => el.getBoundingClientRect().bottom);
    const barTop = await page.locator('#tabbar').evaluate((el) => el.getBoundingClientRect().top);
    expect(lastBottom).toBeLessThanOrEqual(barTop);
  });
});
