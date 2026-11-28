import { describe, expect, it } from 'vitest';
import { addLogEntry, formatMinutes, labelForTask, newLogId, periodStart, previousStart, removeLogEntry, timeStats } from '../../src/core/poolTime.ts';
import type { PoolDoc, PoolLogEntry } from '../../src/core/types.ts';
import { DEFAULT_MODEL, DEFAULT_SETTINGS } from '../../src/core/pool.ts';
import { parsePoolDoc } from '../../src/core/validate.ts';

const e = (id: string, date: string, label: string, minutes: number): PoolLogEntry => ({ id, date, label, minutes });
const LOG: PoolLogEntry[] = [
  e('a', '2026-11-24', 'Aspirateur', 30), // lundi de la semaine en cours
  e('b', '2026-11-27', 'Préfiltre', 10),
  e('c', '2026-11-28', 'Aspirateur', 25),
  e('d', '2026-11-20', 'Aspirateur', 40), // semaine précédente
  e('e', '2026-10-05', 'Nettoyage du filtre', 90),
  e('f', '2025-06-01', 'Brossage du mur sud', 60),
  e('g', '2026-12-01', 'Aspirateur', 30), // futur : ignoré
];

describe('temps passé à la piscine', () => {
  it('périodes : semaine du lundi, mois, année', () => {
    expect(periodStart('2026-11-28', 'week')).toBe('2026-11-23');
    expect(periodStart('2026-11-28', 'month')).toBe('2026-11-01');
    expect(periodStart('2026-11-28', 'year')).toBe('2026-01-01');
    expect(previousStart('2026-01-01', 'month')).toBe('2025-12-01');
    expect(previousStart('2026-11-23', 'week')).toBe('2026-11-16');
  });

  it('semaine : total, semaine précédente, répartition, 8 semaines d\'historique', () => {
    const s = timeStats(LOG, 'week', '2026-11-28');
    expect(s.current).toBe(65);
    expect(s.previous).toBe(40);
    expect(s.byOperation).toEqual([{ label: 'Aspirateur', minutes: 55, count: 2 }, { label: 'Préfiltre', minutes: 10, count: 1 }]);
    expect(s.history).toHaveLength(8);
    expect(s.history.at(-1)).toMatchObject({ start: '2026-11-23', minutes: 65 });
    expect(s.entries.map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('mois et année', () => {
    expect(timeStats(LOG, 'month', '2026-11-28')).toMatchObject({ current: 105, previous: 90 });
    const y = timeStats(LOG, 'year', '2026-11-28');
    expect(y).toMatchObject({ current: 195, previous: 60 });
    expect(y.history.map((h) => h.label)).toEqual(['2022', '2023', '2024', '2025', '2026']);
  });

  it('format des durées', () => {
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(135)).toBe('2 h 15');
    expect(formatMinutes(65)).toBe('1 h 05');
  });

  it('libellés stables, ajout et suppression', () => {
    expect(labelForTask('pompe', 'Couper la pompe')).toBe('Pompe');
    expect(labelForTask('uv-piscine', 'Lampe UV piscine 75 W')).toBe('Lampe UV piscine 75 W');
    const pool: PoolDoc = { version: 1, location: { lat: 50.44, lon: 3.97 }, settings: DEFAULT_SETTINGS, model: DEFAULT_MODEL, equipment: { pump: '4h', uv: 'off' }, readings: [], done: {}, log: [] };
    const p1 = addLogEntry(pool, e('x', '2026-11-28', 'Aspirateur', 20));
    const p2 = addLogEntry(p1, e('y', '2026-11-27', 'Préfiltre', 5));
    expect(p2.log.map((x) => x.id)).toEqual(['y', 'x']);
    expect(removeLogEntry(p2, 'x').log.map((x) => x.id)).toEqual(['y']);
    expect(newLogId(1_700_000_000_000, 0.5)).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  });

  it('validation du journal', () => {
    const base = { location: { lat: 50.44, lon: 3.97 }, equipment: { pump: '4h', uv: 'off' } };
    expect(parsePoolDoc(base)!.log).toEqual([]);
    expect(parsePoolDoc({ ...base, log: [{ id: 'a1', date: '2026-11-28', label: 'Aspirateur', minutes: 30, taskId: 'aspirateur' }] })!.log).toHaveLength(1);
    expect(() => parsePoolDoc({ ...base, log: [{ id: 'a1', date: '2026-11-28', label: 'Aspirateur', minutes: 0 }] })).toThrow(/opération n° 1/);
    expect(() => parsePoolDoc({ ...base, log: [{ id: '<x>', date: '2026-11-28', label: 'A', minutes: 5 }] })).toThrow(/opération n° 1/);
  });
});
