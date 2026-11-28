import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DataError, parseMealsDoc, parseSubscriptions, parseTasksDoc, parseVapidPublic } from '../../src/core/validate.ts';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/tasks.json', import.meta.url), 'utf8'));

describe('validation des fichiers', () => {
  it('accepte le tasks.json réel', () => {
    const doc = parseTasksDoc(fixture);
    expect(doc.tasks.map((t) => t.id)).toContain('foodbag');
    expect(doc.reminders).toEqual({ leadDays: 14, repeatOverdueDays: 3 });
  });

  it('refuse une échéance mal formée, avec un message clair', () => {
    const bad = structuredClone(fixture);
    bad.tasks[0].due = '10/04/2027';
    expect(() => parseTasksDoc(bad)).toThrow(DataError);
    expect(() => parseTasksDoc(bad)).toThrow(/tâche n° 1 : échéance invalide/);
  });

  it('refuse un id en double et un intervalle absurde', () => {
    const dup = structuredClone(fixture);
    dup.tasks[1].id = dup.tasks[0].id;
    expect(() => parseTasksDoc(dup)).toThrow(/id en double/);
    const zero = structuredClone(fixture);
    zero.tasks[0].intervalMonths = 0;
    expect(() => parseTasksDoc(zero)).toThrow(/intervalMonths/);
  });

  it('repas : nettoie Foodbag sur N.A. et refuse un « by » inconnu', () => {
    expect(parseMealsDoc({ days: { '2026-11-28': { dinner: { by: 'na', foodbag: true } } } }).days['2026-11-28']).toEqual({ dinner: { by: 'na' } });
    expect(() => parseMealsDoc({ days: { '2026-11-28': { dinner: { by: 'chef' } } } })).toThrow(DataError);
    expect(parseMealsDoc(null)).toEqual({ version: 1, days: {} });
  });

  it('abonnements : ne garde que des entrées https complètes', () => {
    expect(parseSubscriptions([
      { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'a', auth: 'b' } },
      { endpoint: 'http://evil.test', keys: { p256dh: 'a', auth: 'b' } },
      { endpoint: 'https://x' },
    ])).toHaveLength(1);
  });

  it('clé publique : base64url uniquement', () => {
    expect(parseVapidPublic({ publicKey: 'BCDm_-x' })).toBe('BCDm_-x');
    expect(parseVapidPublic({ publicKey: '<script>' })).toBeNull();
  });
});
