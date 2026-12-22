import { expect, settle, test } from './fixtures.ts';

test.describe('temps passé à la piscine', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=piscine]');
  });

  test('durée notée en marquant une tâche du programme', async ({ signedIn: page, gh }) => {
    await page.click('[data-task=pompe] .row-link');
    await settle(page);
    await page.click('#pool-sheet .dchip:has-text("15 min")');
    await page.click('#pool-done');
    await expect(page.locator('#toast-text')).toHaveText('Couper la pompe : fait (15 min).');
    const log = gh.putsFor('pool.json')[0]!.data.log;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ date: '2026-11-28', label: 'Pompe', minutes: 15, taskId: 'pompe' });
    await expect(page.locator('#time-week-value')).toHaveText('15 min');
  });

  test('sans durée : rien dans le journal', async ({ signedIn: page, gh }) => {
    await page.click('[data-task=pompe] .row-link');
    await settle(page);
    await page.click('#pool-done');
    await expect(page.locator('#toast-text')).toHaveText('Couper la pompe : fait.');
    expect(gh.putsFor('pool.json')[0]!.data.log).toEqual([]);
  });

  test('opération libre avec durée personnalisée', async ({ signedIn: page, gh }) => {
    await page.click('#add-operation');
    await settle(page);
    await expect(page.locator('#operation-save')).toBeDisabled();
    await page.click('#operation-sheet .suggestions .dchip:has-text("Taille des plantes")');
    await page.fill('#operation-sheet .duration-input', '40');
    await page.click('#operation-save');
    await expect(page.locator('#toast-text')).toHaveText('Taille des plantes : 40 min noté.');
    expect(gh.putsFor('pool.json')[0]!.data.log[0]).toMatchObject({ label: 'Taille des plantes', minutes: 40 });
    expect(gh.putsFor('pool.json')[0]!.data.log[0].taskId).toBeUndefined();
  });

  test('durée tapée chiffre par chiffre, même en passant par une durée rapide', async ({ signedIn: page }) => {
    await page.click('#add-operation');
    await settle(page);
    const input = page.locator('#operation-sheet .duration-input');
    for (const v of ['50', '100', '150']) {
      await input.fill('');
      await input.pressSequentially(v);
      await expect(input).toHaveValue(v);
    }
    await page.click('#operation-sheet .duration-chips:not(.suggestions) .dchip:has-text("30 min")');
    await expect(input).toHaveValue('');
  });

  test('remplacement de la lampe UV 75 W : durée notée dans le journal piscine', async ({ signedIn: page, gh }) => {
    await page.click('#ok-tasks summary');
    await page.click('#ok-tasks [data-task="task-uv-piscine"] .row-link');
    await settle(page);
    await page.click('#task-sheet .dchip:has-text("30 min")');
    await page.click('#sheet-done');
    await expect(page.locator('#toast-text')).toHaveText(/Lampe UV piscine 75 W : fait/);
    await expect.poll(() => gh.putsFor('pool.json').length).toBe(1);
    expect(gh.putsFor('pool.json')[0]!.data.log[0]).toMatchObject({ label: 'Lampe UV piscine 75 W', minutes: 30, taskId: 'uv-piscine' });
  });
});

test.describe('statistiques du temps piscine', () => {
  test('semaine, mois, année ; suppression avec annulation', async ({ page, gh }) => {
    (gh.files['pool.json'] as any).log = [
      { id: 'a', date: '2026-11-24', label: 'Aspirateur', minutes: 30, taskId: 'aspirateur' },
      { id: 'b', date: '2026-11-27', label: 'Préfiltre', minutes: 10, taskId: 'prefiltre' },
      { id: 'c', date: '2026-11-28', label: 'Aspirateur', minutes: 25, taskId: 'aspirateur' },
      { id: 'd', date: '2026-11-20', label: 'Aspirateur', minutes: 40, taskId: 'aspirateur' },
      { id: 'e', date: '2026-10-05', label: 'Nettoyage du filtre', minutes: 90, taskId: 'filtre-saison' },
    ];
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./#piscine');
    await expect(page.locator('#time-week-value')).toHaveText('1 h 05');
    await page.click('#time-week');
    await expect(page.locator('#large-title')).toHaveText('Statistiques');
    await expect(page.locator('#pool-time-total')).toHaveText('1 h 05');
    await expect(page.locator('#pool-time-compare')).toHaveText('40 min la semaine dernière (+25 min)');
    await expect(page.locator('#pool-by-op dt')).toHaveText(['Aspirateur (2 fois)', 'Préfiltre']);
    await expect(page.locator('.tb-col')).toHaveCount(8);

    await page.click('#pool-period input[value=month]');
    await expect(page.locator('#pool-time-total')).toHaveText('1 h 45');
    await expect(page.locator('#pool-time-compare')).toHaveText('1 h 30 le mois dernier (+15 min)');
    await expect(page.locator('.tb-col')).toHaveCount(12);
    await page.click('#pool-period input[value=year]');
    await expect(page.locator('#pool-time-total')).toHaveText('3 h 15');

    await page.click('#pool-period input[value=week]');
    await page.click('[data-entry=c] .delete-entry');
    await expect(page.locator('#toast-text')).toHaveText('Aspirateur (25 min) supprimé.');
    await expect(page.locator('#pool-time-total')).toHaveText('40 min');
    expect(gh.putsFor('pool.json')[0]!.data.log.map((x: any) => x.id).sort()).toEqual(['a', 'b', 'd', 'e']);
    await page.click('#toast-action');
    await expect(page.locator('#toast-text')).toHaveText('Rétabli.');
    await expect(page.locator('#pool-time-total')).toHaveText('1 h 05');
  });

  test('section Repas par défaut, inchangée', async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=stats]');
    await expect(page.locator('#stats-section input[value=repas]')).toBeChecked();
    await expect(page.locator('.metric-pct')).toHaveText(['75 %', '75 %']);
  });
});
