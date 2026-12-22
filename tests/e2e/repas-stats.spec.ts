import { expect, test } from './fixtures.ts';

test.describe('onglet Repas', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=repas]');
    await expect(page.locator('#large-title')).toHaveText('Repas');
  });

  test('commande Foodbag : échéance, puis commandé', async ({ signedIn: page, gh }) => {
    await expect(page.locator('#foodbag-card .fb-sub')).toHaveText('Avant le mardi 1er déc. soir');
    await page.click('[data-foodbag]');
    await expect(page.locator('#foodbag-card .fb-done')).toHaveText('Commandé');
    await expect(page.locator('#foodbag-card .fb-sub')).toHaveText('Prochaine commande avant le mardi 8 déc. soir');
    await expect(page.locator('#toast-text')).toHaveText('Commander Foodbag : fait. Prochaine commande avant le 8 déc. 2026.');
    const t = gh.putsFor('tasks.json')[0]!.data.tasks.find((x: any) => x.id === 'foodbag');
    expect(t).toMatchObject({ lastDone: '2026-11-28', due: '2026-12-08' });
  });

  test('saisie groupée en une écriture, effacement, N.A. sans Foodbag', async ({ signedIn: page, gh }) => {
    await page.click('[data-meal=lunch] [data-fb]');
    await expect(page.locator('[data-meal=lunch] [data-by=me]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-meal=lunch]')).toHaveClass(/is-fb/);
    await page.click('[data-meal=dinner] [data-by=other]');
    await page.click('[data-meal=breakfast] [data-by=me]');
    await page.click('[data-meal=breakfast] [data-by=me]');
    await expect(page.locator('[data-meal=breakfast] [data-by=me]')).toHaveAttribute('aria-pressed', 'false');
    await page.click('[data-meal=dinner] [data-by=na]');
    await expect(page.locator('[data-meal=dinner] [data-fb]')).toBeDisabled();

    await expect(page.locator('#save-state')).toHaveText('Enregistré');
    const writes = gh.putsFor('meals.json');
    expect(writes).toHaveLength(1);
    expect(writes[0]!.data.days['2026-11-28']).toEqual({ lunch: { by: 'me', foodbag: true }, dinner: { by: 'na' } });
    expect(writes[0]!.data.days['2026-11-22']).toBeDefined(); // les autres jours sont conservés
  });

  test('relire pendant un enregistrement lent ne fait pas disparaître la saisie', async ({ signedIn: page, gh }) => {
    gh.putDelayMs = 1500;
    await page.click('[data-meal=lunch] [data-by=me]');
    await expect(page.locator('#save-state')).toHaveText('Enregistrement…');
    // Deuxième saisie et retour au premier plan pendant le premier envoi.
    await page.click('[data-meal=dinner] [data-by=other]');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => gh.putsFor('meals.json').length, { timeout: 8000 }).toBe(2);
    await expect(page.locator('#save-state')).toHaveText('Enregistré');
    await expect(page.locator('[data-meal=lunch] [data-by=me]')).toHaveAttribute('aria-pressed', 'true');
    expect(gh.putsFor('meals.json').at(-1)!.data.days['2026-11-28']).toEqual({ lunch: { by: 'me' }, dinner: { by: 'other' } });
  });

  test('app restée ouverte la nuit : Repas passe au nouveau jour', async ({ signedIn: page }) => {
    await expect(page.locator('.day[data-day="2026-11-28"]')).toHaveAttribute('aria-selected', 'true');
    await page.clock.setFixedTime(new Date('2026-11-29T09:00:00+01:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('.day[data-day="2026-11-29"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('navigation dans la semaine, jours futurs désactivés', async ({ signedIn: page }) => {
    await expect(page.locator('#week-label')).toHaveText('23 – 29 novembre');
    await expect(page.locator('.day[data-day="2026-11-29"]')).toBeDisabled();
    await page.click('.day[data-day="2026-11-26"]');
    await expect(page.locator('#day-title span').first()).toHaveText('Jeudi 26 novembre');
    await expect(page.locator('[data-meal=dinner]')).toHaveClass(/is-fb/);
    await page.click('#week-prev');
    await expect(page.locator('#week-label')).toHaveText('16 – 22 novembre');
    await page.click('#week-next');
    await expect(page.locator('#week-next')).toBeDisabled();
  });
});

test.describe('onglet Statistiques', () => {
  test('7 jours puis tout, détail d\'une barre', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=stats]');
    await expect(page.locator('.metric-pct')).toHaveText(['75 %', '75 %']);
    await expect(page.locator('#coverage')).toHaveText('17 repas saisis sur 21 possibles pour la période.');
    await page.click('#period input[value=all]');
    await expect(page.locator('.metric-pct')).toHaveText(['75 %', '69 %']);
    await page.click('.bar-row[data-row="3"]');
    await expect(page.locator('.bar-row[data-row="3"] .bar-detail')).toHaveText("Moi 9, quelqu'un d'autre 4, N.A. 5 ; Foodbag : 3 par moi, 1 par quelqu'un d'autre.");
  });

  test('sans données : invitation à saisir', async ({ page, gh }) => {
    gh.files['meals.json'] = { version: 1, days: {} };
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./#stats');
    await expect(page.locator('.metric-pct')).toHaveText(['—', '—']);
    await expect(page.locator('#by-meal')).toContainText("Saisis tes repas dans l'onglet Repas");
  });
});
