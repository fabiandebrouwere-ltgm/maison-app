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
