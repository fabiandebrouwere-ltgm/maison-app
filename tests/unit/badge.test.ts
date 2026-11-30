import { describe, expect, it } from 'vitest';
import { badgeCount } from '../../src/core/badge.ts';
import type { PoolTask } from '../../src/core/pool.ts';
import type { TasksDoc } from '../../src/core/types.ts';

const doc: TasksDoc = {
  version: 1,
  tasks: [
    { id: 'retard', name: 'En retard', intervalMonths: 6, lastDone: null, due: '2026-11-20' },
    { id: 'jour', name: "Aujourd'hui", intervalMonths: 6, lastDone: null, due: '2026-11-30' },
    { id: 'bientot', name: 'Bientôt', intervalMonths: 6, lastDone: null, due: '2026-12-05' },
    { id: 'uv-piscine', name: 'Lampe UV', category: 'Piscine', intervalMonths: 24, lastDone: null, due: '2026-11-01' },
    { id: 'foodbag', name: 'Commander Foodbag', recurrence: 'weekly', dueWeekday: 2, remindAt: [{ weekday: 1, hour: 19 }], lastDone: null, due: '2026-12-01' },
  ],
} as TasksDoc;

const pool = (level: PoolTask['level'], inDays?: number): PoolTask => ({ id: `p-${level}-${inDays}`, name: 'x', level, reason: '', ...(inDays !== undefined ? { inDays } : {}) });

describe('pastille de l\'icône', () => {
  it('compte les tâches en retard ou du jour, piscine comprise', () => {
    expect(badgeCount(doc, [], '2026-11-30')).toBe(3);
  });

  it('Foodbag compte le jour de la commande, pas la veille', () => {
    const only = { ...doc, tasks: doc.tasks.filter((t) => t.id === 'foodbag') };
    expect(badgeCount(only, [], '2026-11-30')).toBe(0);
    expect(badgeCount(only, [], '2026-12-01')).toBe(1);
  });

  it("entretien piscine : « au plus vite » et « aujourd'hui » seulement", () => {
    expect(badgeCount(null, [pool('urgent'), pool('soon', 0), pool('soon', 2), pool('possible'), pool('ok')], '2026-11-30')).toBe(2);
  });

  it('rien à faire : 0', () => {
    expect(badgeCount(null, [], '2026-11-30')).toBe(0);
  });
});
