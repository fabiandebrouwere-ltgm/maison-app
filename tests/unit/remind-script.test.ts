import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { run } from '../../scripts/remind.ts';
import type { PushMessage } from '../../src/core/types.ts';

const SUB = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'p', auth: 'a' }, device: 'iPhone' };

function dataDir(subs: unknown[] = [SUB]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'maison-'));
  writeFileSync(path.join(dir, 'tasks.json'), readFileSync(new URL('../fixtures/tasks.json', import.meta.url)));
  writeFileSync(path.join(dir, 'subscriptions.json'), JSON.stringify(subs));
  return dir;
}
const read = (dir: string, f: string) => JSON.parse(readFileSync(path.join(dir, f), 'utf8'));

describe('script de rappels', () => {
  it('envoie le rappel Foodbag du lundi soir et mémorise l\'envoi', async () => {
    const dir = dataDir();
    const sent: PushMessage[] = [];
    const code = await run({ dataDir: dir, env: { TODAY: '2026-11-30', NOW_HOUR: '19' }, send: async (_s, m) => { sent.push(m); }, log: () => {} });
    expect(code).toBe(0);
    expect(sent.map((m) => m.title)).toEqual(['Commander Foodbag']);
    // Lundi : Foodbag est pour demain, rien en retard → pastille effacée.
    expect(sent[0]!.appBadge).toBe(0);
    expect(Object.keys(read(dir, 'notify-state.json'))).toEqual(['foodbag|2026-12-01|1']);
    // Deuxième passage : rien
    const again: PushMessage[] = [];
    await run({ dataDir: dir, env: { TODAY: '2026-11-30', NOW_HOUR: '20' }, send: async (_s, m) => { again.push(m); }, log: () => {} });
    expect(again).toEqual([]);
  });

  it('test sans appareil abonné : échec visible (code 1)', async () => {
    const lines: string[] = [];
    const code = await run({ dataDir: dataDir([]), env: { TEST_PUSH: 'true' }, send: async () => {}, log: (l) => lines.push(l) });
    expect(code).toBe(1);
    expect(lines.join('\n')).toMatch(/Aucun appareil abonné/);
  });

  it('message libre : envoyé seul, tronqué, sans pastille ni mise à jour des rappels', async () => {
    const dir = dataDir();
    const sent: PushMessage[] = [];
    const code = await run({
      dataDir: dir,
      // Lundi 19 h : le rappel Foodbag serait dû, il ne doit pas partir avec le message.
      env: { TODAY: '2026-11-30', NOW_HOUR: '19', PUSH_TITLE: ' Revue de l\'app ', PUSH_BODY: `  ${'x'.repeat(400)}  ` },
      send: async (_s, m) => { sent.push(m); },
      log: () => {},
    });
    expect(code).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: "Revue de l'app", tag: 'message' });
    expect(sent[0]!.body).toHaveLength(300);
    expect(sent[0]!.appBadge).toBeUndefined();
    expect(() => read(dir, 'notify-state.json')).toThrow();
  });

  it('message vide : rappels habituels', async () => {
    const sent: PushMessage[] = [];
    await run({ dataDir: dataDir(), env: { TODAY: '2026-11-30', NOW_HOUR: '19', PUSH_BODY: '   ' }, send: async (_s, m) => { sent.push(m); }, log: () => {} });
    expect(sent.map((m) => m.title)).toEqual(['Commander Foodbag']);
  });

  it('retire un abonnement expiré (410)', async () => {
    const dir = dataDir([SUB, { ...SUB, endpoint: 'https://web.push.apple.com/old', device: 'ancien' }]);
    const code = await run({
      dataDir: dir,
      env: { TEST_PUSH: 'true' },
      send: async (s) => { if (s.endpoint.endsWith('old')) throw Object.assign(new Error('gone'), { statusCode: 410 }); },
      log: () => {},
    });
    expect(code).toBe(0);
    expect(read(dir, 'subscriptions.json')).toHaveLength(1);
  });

  it('publie la clé publique pour l\'app', async () => {
    const dir = dataDir();
    await run({ dataDir: dir, env: { DRY_RUN: 'true', VAPID_PUBLIC_KEY: 'BPUB' }, log: () => {} });
    expect(read(dir, 'vapid-public.json')).toEqual({ publicKey: 'BPUB' });
  });
});

describe('script de rappels : piscine et météo', () => {
  const pool = { version: 1, location: { lat: 50.44, lon: 3.97 }, equipment: { pump: '4h', uv: 'off' }, readings: [], done: {} };
  /** Réponse Open-Meteo : 30 jours doux, gel la nuit suivant `today`. */
  const openMeteo = (today: string, frostTonight: boolean) => {
    const time: string[] = []; const max: number[] = []; const min: number[] = []; const mean: number[] = []; const rad: number[] = []; const gust: number[] = [];
    for (let i = -30; i <= 7; i++) {
      const d = new Date(Date.parse(today) + i * 86400000).toISOString().slice(0, 10);
      time.push(d); max.push(8); mean.push(5); rad.push(2); gust.push(30);
      min.push(frostTonight && i === 1 ? -3 : 2);
    }
    return { daily: { time, temperature_2m_max: max, temperature_2m_min: min, temperature_2m_mean: mean, shortwave_radiation_sum: rad, wind_gusts_10m_max: gust } };
  };

  it('gel cette nuit : notification « Couper la pompe » une seule fois, météo enregistrée', async () => {
    const dir = dataDir();
    writeFileSync(path.join(dir, 'pool.json'), JSON.stringify(pool));
    const sent: PushMessage[] = [];
    const urls: string[] = [];
    const opts = { dataDir: dir, env: { TODAY: '2026-11-28', NOW_HOUR: '8' }, send: async (_s: unknown, m: PushMessage) => { sent.push(m); }, fetchJson: async (u: string) => { urls.push(u); return openMeteo('2026-11-28', true); }, log: () => {} };
    expect(await run(opts)).toBe(0);
    const pump = sent.find((m) => m.tag === 'pool-pompe');
    expect(pump).toMatchObject({ title: 'Couper la pompe', body: 'Au plus vite : Gel prévu cette nuit (-3 °C).' });
    expect(pump!.url.endsWith('#piscine/entretien/pompe')).toBe(true);
    // La pastille compte la pompe à couper au plus vite ; toutes les notifications portent la même valeur.
    expect(pump!.appBadge).toBeGreaterThanOrEqual(1);
    expect(new Set(sent.map((m) => m.appBadge)).size).toBe(1);
    expect(urls[0]).toContain('latitude=50.44');
    expect(read(dir, 'weather.json').days).toHaveLength(38);

    sent.length = 0;
    await run(opts);
    expect(sent.filter((m) => m.tag === 'pool-pompe')).toHaveLength(0);
  });

  it('passage de nuit : météo enregistrée, rien d\'envoyé, rappel au passage de jour', async () => {
    const dir = dataDir();
    writeFileSync(path.join(dir, 'pool.json'), JSON.stringify(pool));
    const sent: PushMessage[] = [];
    const at = (h: string) => run({ dataDir: dir, env: { TODAY: '2026-11-28', NOW_HOUR: h }, send: async (_s, m) => { sent.push(m); }, fetchJson: async () => openMeteo('2026-11-28', true), log: () => {} });
    expect(await at('3')).toBe(0);
    expect(sent).toEqual([]);
    expect(read(dir, 'weather.json').days).toHaveLength(38);
    await at('14');
    expect(sent.filter((m) => m.tag === 'pool-pompe')).toHaveLength(1);
  });

  it('météo indisponible : garde les dernières prévisions, ne plante pas', async () => {
    const dir = dataDir();
    writeFileSync(path.join(dir, 'pool.json'), JSON.stringify(pool));
    const lines: string[] = [];
    const code = await run({ dataDir: dir, env: { TODAY: '2026-11-28', NOW_HOUR: '8', DRY_RUN: 'true' }, fetchJson: async () => { throw new Error('réseau'); }, log: (l) => lines.push(l) });
    expect(code).toBe(0);
    expect(lines.join('\n')).toMatch(/Météo indisponible \(réseau\)/);
  });

  it('sans pool.json : comportement inchangé, aucun appel météo', async () => {
    let called = false;
    await run({ dataDir: dataDir(), env: { TODAY: '2026-11-28', NOW_HOUR: '8', DRY_RUN: 'true' }, fetchJson: async () => { called = true; return {}; }, log: () => {} });
    expect(called).toBe(false);
  });
});
