import { expect, settle, test } from './fixtures.ts';

test.describe('connexion', () => {
  test('jeton refusé puis accepté', async ({ page, gh, cspViolations }) => {
    await page.goto('./');
    await page.fill('#token', 'mauvais');
    await page.click('#setup-form button[type=submit]');
    await expect(page.locator('#setup-error')).toHaveText('Jeton refusé : vérifie-le et réessaie.');
    await page.fill('#token', 'good');
    await page.click('#setup-form button[type=submit]');
    await expect(page.locator('#large-title')).toHaveText('Maison');
    await expect(page.locator('.hero-name')).toHaveText('Cartouche NV30');
    expect(gh.foreignHosts.size, [...gh.foreignHosts].join(', ')).toBe(0);
    expect(cspViolations).toEqual([]);
  });

  test('se déconnecter efface les données locales', async ({ signedIn: page }) => {
    await page.click('#open-settings');
    await settle(page);
    await page.click('#change-token');
    await expect(page.locator('#setup')).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('maison.')))).toEqual([]);
  });
});

test.describe('onglet Maison', () => {
  test('prochaine échéance et liste, sans la commande Foodbag ni la piscine', async ({ signedIn: page }) => {
    await expect(page.locator('.hero-name')).toHaveText('Cartouche NV30');
    await expect(page.locator('.ring-num')).toHaveText('133');
    await expect(page.locator('#list .row-title')).toHaveText([
      'Charbon actif', 'Chaussures de run', 'Lampe UV Cintropur', "Renouveler le jeton GitHub de l'app",
    ]);
    await expect(page.locator('[data-open="foodbag"]')).toHaveCount(0);
    await expect(page.locator('[data-open="uv-piscine"]')).toHaveCount(0);
  });

  test('marquer comme fait (hier) puis annuler', async ({ signedIn: page, gh }) => {
    await page.click('#list [data-open="chaussures-run"]');
    await settle(page);
    await expect(page.locator('#sheet-title')).toHaveText('Chaussures de run');
    await page.click('.segmented input[value=yesterday]');
    await page.click('#sheet-done');
    await expect(page.locator('#toast-text')).toHaveText('Chaussures de run : fait. Prochaine fois le 27 sept. 2027.');
    const t = gh.putsFor('tasks.json')[0]!.data.tasks.find((x: any) => x.id === 'chaussures-run');
    expect(t).toMatchObject({ lastDone: '2026-11-27', due: '2027-09-27' });

    await page.click('#toast-action');
    await expect(page.locator('#toast-text')).toHaveText('Chaussures de run : annulé.');
    const back = gh.putsFor('tasks.json')[1]!.data.tasks.find((x: any) => x.id === 'chaussures-run');
    expect(back).toMatchObject({ lastDone: '2026-11-01', due: '2027-09-01' });
  });

  test('autre date : jamais dans le futur', async ({ signedIn: page }) => {
    await page.click('.hero [data-open]');
    await settle(page);
    await page.click('.segmented input[value=other]');
    await expect(page.locator('#other-date')).toHaveAttribute('max', '2026-11-28');
  });

  test('pas de double enregistrement pendant une sauvegarde lente', async ({ signedIn: page, gh }) => {
    gh.putDelayMs = 900;
    const id = await page.locator('.hero [data-open]').getAttribute('data-open');
    await page.click('.hero [data-open]');
    await settle(page);
    await page.click('#sheet-done');
    await settle(page);
    await expect(page.locator('.hero [data-open]')).not.toHaveAttribute('data-open', id!);
    await page.click(`#list [data-open="${id}"]`);
    await settle(page, 300);
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    await expect(page.locator('#toast-text')).toContainText('fait');
    expect(gh.putsFor('tasks.json')).toHaveLength(1);
  });

  test('lecture commencée avant « Fait » : elle ne réaffiche pas l\'ancienne échéance', async ({ signedIn: page, gh }) => {
    // La lecture lit l'ancien fichier, puis n'arrive qu'après l'enregistrement.
    const stale = JSON.stringify(gh.files['tasks.json'], null, 2);
    let held = false;
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    await page.route('**/contents/data/tasks.json*', async (route) => {
      if (route.request().method() !== 'GET' || held) return route.fallback();
      held = true;
      await gate;
      return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ sha: '1', content: Buffer.from(stale).toString('base64') }) });
    });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => held).toBe(true);
    const name = await page.locator('#hero .hero-name').textContent();
    await page.click('#hero [data-open]');
    await settle(page);
    await page.click('#sheet-done');
    await expect(page.locator('#toast-text')).toContainText('fait. Prochaine fois');
    await expect(page.locator('#hero .hero-name')).not.toHaveText(name!);
    release();
    await page.waitForTimeout(500);
    await expect(page.locator('#hero .hero-name')).not.toHaveText(name!);
  });

  test('données corrompues : message clair, pas de plantage', async ({ page, gh }) => {
    (gh.files['tasks.json'] as any).tasks[0].due = '10/04/2027';
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./');
    await expect(page.locator('#status')).toContainText('échéance invalide');
  });
});
