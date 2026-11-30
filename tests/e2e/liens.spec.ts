// Liens ouverts par les notifications : onglet + feuille de la tâche.
import { expect, test } from './fixtures.ts';

test.describe('liens des notifications', () => {
  test.beforeEach(async ({ page, gh }) => {
    void gh;
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
  });

  test('tâche Maison : la feuille « Marquer comme fait » s\'ouvre, l\'adresse redevient #maison', async ({ page }) => {
    await page.goto('./#maison/tache/chaussures-run');
    await expect(page.locator('#task-sheet')).toHaveAttribute('open', '');
    await expect(page.locator('#sheet-title')).toHaveText('Chaussures de run');
    await expect(page).toHaveURL(/#maison$/);
  });

  test('remplacement piscine : onglet Piscine et feuille de la tâche', async ({ page }) => {
    await page.goto('./#piscine/tache/uv-piscine');
    await expect(page.locator('#large-title')).toHaveText('Piscine');
    await expect(page.locator('#sheet-title')).toHaveText('Lampe UV piscine 75 W');
  });

  test('entretien piscine urgent : feuille de la tâche calculée', async ({ page }) => {
    await page.goto('./#piscine/entretien/pompe');
    await expect(page.locator('#large-title')).toHaveText('Piscine');
    await expect(page.locator('#pool-sheet')).toHaveAttribute('open', '');
    await expect(page.locator('#pool-sheet-title')).toHaveText(/Couper la pompe/);
  });

  test('tâche inconnue ou lien mal formé : onglet seul, aucune feuille', async ({ page }) => {
    await page.goto('./#maison/tache/inexistante');
    await expect(page.locator('.hero-name')).toHaveText('Cartouche NV30');
    await expect(page.locator('#task-sheet')).not.toHaveAttribute('open', '');
    await page.goto('./#piscine/<script>');
    await expect(page.locator('#large-title')).toHaveText('Maison');
  });

  test('lien reçu alors que l\'app est ouverte (changement d\'adresse)', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.hero-name')).toHaveText('Cartouche NV30');
    await page.evaluate(() => { location.hash = '#maison/tache/charbon'; });
    await expect(page.locator('#sheet-title')).toHaveText('Charbon actif');
  });
});

test.describe("pastille de l'icône", () => {
  test('suit les tâches à faire : mise à l\'ouverture, retirée après « Fait », remise après Annuler', async ({ page, gh }) => {
    void gh;
    await page.addInitScript(() => {
      const w = window as unknown as { badges: number[] };
      w.badges = [];
      Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
      Object.assign(navigator, {
        setAppBadge: async (n: number) => { w.badges.push(n); },
        clearAppBadge: async () => { w.badges.push(0); },
      });
      localStorage.setItem('maison.token', 'good');
    });
    const last = () => page.evaluate(() => (window as unknown as { badges: number[] }).badges.at(-1));
    await page.goto('./#piscine');
    // 28/11 : gel cette nuit → « Couper la pompe » au plus vite ; aucune autre tâche en retard.
    await expect.poll(last).toBe(1);
    await page.click('[data-task=pompe] .row-link');
    await page.click('#pool-done');
    await expect.poll(last).toBe(0);
    await page.click('#toast-action');
    await expect.poll(last).toBe(1);
  });

  test('sans autorisation des notifications : pastille jamais touchée', async ({ page, gh }) => {
    void gh;
    await page.addInitScript(() => {
      const w = window as unknown as { badges: number[] };
      w.badges = [];
      Object.assign(navigator, { setAppBadge: async (n: number) => { w.badges.push(n); }, clearAppBadge: async () => { w.badges.push(0); } });
      localStorage.setItem('maison.token', 'good');
    });
    await page.goto('./#piscine');
    await expect(page.locator('[data-task=pompe]')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { badges: number[] }).badges)).toEqual([]);
  });
});
