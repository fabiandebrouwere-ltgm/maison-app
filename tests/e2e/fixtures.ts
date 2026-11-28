// Faux GitHub pour les tests de bout en bout : sert les fichiers du repo privé et enregistre les écritures.
import { readFileSync } from 'node:fs';
import { test as base, expect, type Page } from '@playwright/test';

export const TODAY = '2026-11-28';
const NOW = new Date('2026-11-28T10:00:00+01:00');

export const sampleTasks = () => JSON.parse(readFileSync(new URL('../fixtures/tasks.json', import.meta.url), 'utf8'));
export const sampleMeals = () => ({
  version: 1,
  days: {
    '2026-11-22': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-23': { breakfast: { by: 'me' }, lunch: { by: 'other' }, dinner: { by: 'other', foodbag: true } },
    '2026-11-24': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-25': { breakfast: { by: 'other' }, lunch: { by: 'na' }, dinner: { by: 'me' } },
    '2026-11-26': { breakfast: { by: 'me' }, lunch: { by: 'na' }, dinner: { by: 'me', foodbag: true } },
    '2026-11-27': { breakfast: { by: 'me' }, dinner: { by: 'na' } },
    '2026-10-01': { dinner: { by: 'other' } },
  },
});

/** Météo type autour du 28/11/2026 : doux, gel la nuit du 28 au 29, vent fort le 1er décembre. */
export const sampleWeather = () => {
  const days = [];
  for (let i = -30; i <= 7; i++) {
    const date = new Date(Date.parse('2026-11-28T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10);
    days.push({ date, tMin: i === 1 ? -3 : 2, tMax: 8, tMean: 5, radiation: 2, gustMax: i === 3 ? 75 : 30 });
  }
  return { fetchedAt: '2026-11-28T07:02:00Z', days };
};
export const samplePool = () => ({
  version: 1,
  location: { lat: 50.44, lon: 3.97 },
  equipment: { pump: '4h', uv: 'off' },
  readings: [],
  done: {},
  log: [] as Array<Record<string, unknown>>,
});

export interface Put { file: string; message: string; data: any }

export class FakeGitHub {
  files: Record<string, unknown> = {
    'tasks.json': sampleTasks(),
    'meals.json': sampleMeals(),
    'subscriptions.json': [],
    'pool.json': samplePool(),
    'weather.json': sampleWeather(),
    'vapid-public.json': { publicKey: 'BCDmAEcCaAct24CzG2cy_4idVak6hZcfT4aJPunjFYEDHpOQJ0pM84cfPZr7VWC257EfMqAG8o46DtA6g1KyedU' },
  };
  puts: Put[] = [];
  dispatches: unknown[] = [];
  /** Requêtes vers des hôtes autres que l'app et api.github.com. */
  foreignHosts = new Set<string>();
  putDelayMs = 0;
  token = 'good';
  private sha = 1;

  async attach(page: Page) {
    page.on('request', (req) => {
      const host = new URL(req.url()).host;
      if (host !== 'localhost:4173' && host !== 'api.github.com') this.foreignHosts.add(host);
    });
    await page.route('https://api.github.com/**', async (route) => {
      const req = route.request();
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (req.headers().authorization !== `Bearer ${this.token}`) return route.fulfill({ status: 401, headers: cors, body: '{}' });
      const url = new URL(req.url());
      const contents = url.pathname.match(/\/contents\/data\/(.+)$/);
      if (contents) {
        const file = contents[1]!;
        if (req.method() === 'GET') {
          if (!(file in this.files)) return route.fulfill({ status: 404, headers: cors, body: '{}' });
          const content = Buffer.from(JSON.stringify(this.files[file], null, 2)).toString('base64');
          return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ sha: String(this.sha), content }) });
        }
        if (req.method() === 'PUT') {
          if (this.putDelayMs) await new Promise((r) => setTimeout(r, this.putDelayMs));
          const body = req.postDataJSON();
          const data = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
          this.files[file] = data;
          this.puts.push({ file, message: body.message, data });
          this.sha++;
          return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ content: { sha: String(this.sha) } }) });
        }
      }
      if (url.pathname.endsWith('/dispatches')) {
        this.dispatches.push(req.postDataJSON());
        return route.fulfill({ status: 204, headers: cors });
      }
      return route.fulfill({ status: 404, headers: cors, body: '{}' });
    });
  }

  putsFor(file: string) { return this.puts.filter((p) => p.file === file); }
}

export const test = base.extend<{ gh: FakeGitHub; signedIn: Page; cspViolations: string[] }>({
  cspViolations: async ({ page }, use) => {
    const v: string[] = [];
    page.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text())) v.push(m.text()); });
    await use(v);
  },
  gh: async ({ page }, use) => {
    const gh = new FakeGitHub();
    await gh.attach(page);
    await page.clock.setFixedTime(NOW);
    await use(gh);
  },
  /** Page déjà connectée, sur l'onglet Maison, données chargées. */
  signedIn: async ({ page, gh }, use) => {
    void gh;
    await page.addInitScript(() => localStorage.setItem('maison.token', 'good'));
    await page.goto('./');
    await expect(page.locator('#hero .ring')).toBeVisible();
    await use(page);
  },
});

export { expect };

/** Fin des animations de feuille. */
export const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);
