import { expect, settle, test } from './fixtures.ts';

test.describe('onglet Piscine', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.click('.tab[data-tab=piscine]');
    await expect(page.locator('#large-title')).toHaveText('Piscine');
  });

  test("eau estimée, gel cette nuit : couper la pompe au plus vite", async ({ signedIn: page }) => {
    await expect(page.locator('#water-card .hero-kicker')).toHaveText('Eau estimée');
    await expect(page.locator('#water-temp')).toHaveText(/^\d+,\d$/);
    const urgent = page.locator('.pool-tasks[data-level=urgent]');
    await expect(urgent.locator('[data-task=pompe] .row-title')).toHaveText('Couper la pompe');
    await expect(urgent.locator('[data-task=pompe] .row-sub')).toHaveText('Gel prévu cette nuit (-3 °C).');
    await expect(page.locator('#piscine-dot')).toBeVisible();
    await expect(page.locator('#alerts .alert.frost')).toContainText('Gel cette nuit');
    await expect(page.locator('#alerts .alert.wind')).toContainText('rafales à 75 km/h');
    await expect(page.locator('#forecast .fc-row')).toHaveCount(7);
    await expect(page.locator('.pool-tasks [data-task=releve] .row-title')).toHaveText("Relever la température de l'eau");
  });

  test('marquer « couper la pompe » : équipement mis à jour, annulable', async ({ signedIn: page, gh }) => {
    await page.click('[data-task=pompe] .row-link');
    await settle(page);
    await expect(page.locator('#pool-sheet-title')).toHaveText('Couper la pompe');
    await page.click('#pool-done');
    await expect(page.locator('#toast-text')).toHaveText('Couper la pompe : fait.');
    const saved = gh.putsFor('pool.json')[0]!.data;
    expect(saved.equipment).toEqual({ pump: 'off', uv: 'off' });
    expect(saved.done.pompe).toBe('2026-11-28');
    await expect(page.locator('#pump-state')).toHaveText('coupée');
    await page.click('#toast-action');
    await expect(page.locator('#toast-text')).toHaveText('Couper la pompe : annulé.');
    expect(gh.putsFor('pool.json')[1]!.data.equipment).toEqual({ pump: '4h', uv: 'off' });
    expect(gh.putsFor('pool.json')[1]!.data.done).toEqual({});
  });

  test("relevé au thermomètre : l'eau passe en « mesurée »", async ({ signedIn: page, gh }) => {
    await page.click('#add-reading');
    await settle(page);
    await expect(page.locator('#reading-save')).toBeDisabled();
    await page.fill('#reading-value', '8,4');
    await page.click('#reading-save');
    await expect(page.locator('#toast-text')).toContainText('Relevé enregistré : 8,4 °C');
    expect(gh.putsFor('pool.json')[0]!.data.readings).toEqual([{ date: '2026-11-28', waterC: 8.4 }]);
    await expect(page.locator('#water-temp')).toHaveText('8,4');
    await expect(page.locator('#water-card .hero-kicker')).toHaveText('Eau mesurée');
    await expect(page.locator('.water-chart .reading')).toHaveCount(1);
  });

  test("remplacement de la lampe UV de la piscine : affiché ici, marqué fait via la feuille habituelle", async ({ signedIn: page, gh }) => {
    await page.click('#ok-tasks summary');
    const row = page.locator('#ok-tasks [data-task="task-uv-piscine"]');
    await expect(row.locator('.row-title')).toHaveText('Lampe UV piscine 75 W');
    await expect(row.locator('.row-sub')).toHaveText('Prochain remplacement le 20 mars 2027 (tous les 2 ans).');
    await row.locator('.row-link').click();
    await settle(page);
    await expect(page.locator('#sheet-title')).toHaveText('Lampe UV piscine 75 W');
    await page.click('#sheet-done');
    await expect(page.locator('#toast-text')).toHaveText('Lampe UV piscine 75 W : fait. Prochaine fois le 28 nov. 2028.');
    expect(gh.putsFor('tasks.json')[0]!.data.tasks.find((t: any) => t.id === 'uv-piscine')).toMatchObject({ lastDone: '2026-11-28', due: '2028-11-28' });
  });

  test('mobilier rangé : la ligne quitte les choses à faire', async ({ signedIn: page }) => {
    await page.click('.pool-tasks [data-task=mobilier] .row-link');
    await settle(page);
    await page.click('#pool-done');
    await expect(page.locator('#toast-text')).toContainText('fait.');
    await expect(page.locator('.pool-tasks [data-task=mobilier]')).toHaveCount(0);
  });

  test('toucher « Relever la température » ouvre la saisie', async ({ signedIn: page }) => {
    await page.click('.pool-tasks [data-task=releve] .row-link');
    await settle(page);
    await expect(page.locator('#reading-value')).toBeVisible();
    await expect(page.locator('#pool-sheet')).not.toBeVisible();
  });

  test("relevé absurde refusé", async ({ signedIn: page }) => {
    await page.click('#add-reading');
    await settle(page);
    await page.fill('#reading-value', '80');
    await expect(page.locator('#reading-save')).toBeDisabled();
  });

  test("correction manuelle de l'équipement", async ({ signedIn: page, gh }) => {
    await page.click('#edit-equipment');
    await settle(page);
    await page.getByRole('radiogroup', { name: 'Lampe UV' }).getByRole('radio', { name: 'Allumée' }).check();
    await page.click('#equipment-save');
    await expect(page.locator('#toast-text')).toHaveText('Équipement mis à jour.');
    expect(gh.putsFor('pool.json')[0]!.data.equipment).toEqual({ pump: '4h', uv: 'on' });
    await expect(page.locator('#uv-state')).toHaveText('allumée');
  });

  test('sans pool.json : message explicite', async ({ page, gh }) => {
    delete gh.files['pool.json'];
    await page.reload();
    await expect(page.locator('#view-piscine')).toContainText("data/pool.json n'existe pas encore");
  });
});
