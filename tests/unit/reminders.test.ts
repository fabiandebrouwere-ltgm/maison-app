import { describe, expect, it } from 'vitest';
import { shiftDays } from '../../src/core/dates.ts';
import { planAll, planMonthly } from '../../src/core/reminders.ts';
import type { NotifyState, TasksDoc } from '../../src/core/types.ts';

const URL = 'https://example.test/app/';

function simulate(due: string, from: string, to: string) {
  const doc: TasksDoc = { version: 1, reminders: { leadDays: 14, repeatOverdueDays: 3 }, tasks: [{ id: 'x', name: 'X', intervalMonths: 6, lastDone: null, due }] };
  let state: NotifyState = {};
  const sent: string[] = [];
  for (let d = from; d <= to; d = shiftDays(d, 1)) {
    const r = planMonthly(doc, state, d, URL);
    state = r.state;
    sent.push(...r.notifications.map((n) => `${d} ${n.body}`));
  }
  return sent;
}

const foodbag = (): TasksDoc => ({
  version: 1,
  tasks: [{
    id: 'foodbag', name: 'Commander Foodbag', recurrence: 'weekly', dueWeekday: 2, dueLabel: 'mardi soir',
    remindAt: [{ weekday: 1, hour: 19 }, { weekday: 2, hour: 18 }], lastDone: null, due: '2026-12-01',
  }],
});

describe('rappels mensuels', () => {
  it('J-14, jour J, puis tous les 3 jours', () => {
    expect(simulate('2027-04-10', '2027-03-01', '2027-04-17')).toEqual([
      '2027-03-27 À faire dans 14 jours (10/04/2027)',
      "2027-04-10 À faire aujourd'hui",
      '2027-04-13 En retard de 3 jours',
      '2027-04-16 En retard de 6 jours',
    ]);
  });

  it('une exécution manquée ne fait pas perdre le rappel', () => {
    const doc: TasksDoc = { version: 1, tasks: [{ id: 'x', name: 'X', intervalMonths: 6, lastDone: null, due: '2027-04-10' }] };
    expect(planMonthly(doc, {}, '2027-03-29', URL).notifications).toHaveLength(1);
  });

  it("cocher la tâche remet l'état à zéro", () => {
    const doc: TasksDoc = { version: 1, tasks: [{ id: 'x', name: 'X', intervalMonths: 6, lastDone: null, due: '2027-04-10' }] };
    const r1 = planMonthly(doc, {}, '2027-04-12', URL);
    const moved: TasksDoc = { ...doc, tasks: [{ id: 'x', name: 'X', intervalMonths: 6, lastDone: '2027-04-12', due: '2027-10-12' }] };
    const r2 = planMonthly(moved, r1.state, '2027-04-13', URL);
    expect(r2.notifications).toHaveLength(0);
    expect(r2.state).toEqual({});
  });

  it("le rappel d'une tâche Piscine ouvre la tâche dans l'onglet Piscine", () => {
    const doc: TasksDoc = { version: 1, tasks: [{ id: 'uv-piscine', name: 'Lampe UV piscine 75 W', category: 'Piscine', intervalMonths: 24, lastDone: null, due: '2027-03-20' }] };
    expect(planMonthly(doc, {}, '2027-03-06', URL).notifications[0]!.url).toBe(`${URL}#piscine/tache/uv-piscine`);
  });

  it("le rappel d'une tâche Maison ouvre la tâche dans l'onglet Maison", () => {
    const doc: TasksDoc = { version: 1, tasks: [{ id: 'nv30', name: 'Cartouche NV30', intervalMonths: 6, lastDone: null, due: '2027-04-10' }] };
    expect(planMonthly(doc, {}, '2027-04-10', URL).notifications[0]!.url).toBe(`${URL}#maison/tache/nv30`);
  });

  it('à tout passage de jour, jamais la nuit', () => {
    const doc: TasksDoc = { version: 1, tasks: [{ id: 'x', name: 'X', intervalMonths: 6, lastDone: null, due: '2027-04-10' }] };
    expect(planAll(doc, {}, { date: '2027-03-27', hour: 15 }, URL).notifications).toHaveLength(1);
    expect(planAll(doc, {}, { date: '2027-03-27', hour: 8 }, URL).notifications).toHaveLength(1);
    for (const hour of [0, 3, 7, 22, 23]) {
      const state: NotifyState = { 'y|2027-03-01': { due: '2027-03-01' } };
      expect(planAll(doc, state, { date: '2027-03-27', hour }, URL)).toEqual({ notifications: [], state });
    }
  });
});

describe('rappels Foodbag', () => {
  it('lundi 19 h puis mardi 18 h, une fois chacun', () => {
    const doc = foodbag();
    let st: NotifyState = {};
    const run = (date: string, hour: number) => {
      const r = planAll(doc, st, { date, hour }, URL);
      st = r.state;
      return r.notifications.map((n) => n.body);
    };
    expect(run('2026-11-30', 8)).toEqual([]);
    expect(run('2026-11-30', 18)).toEqual([]);
    expect(run('2026-11-30', 19)).toEqual(['À faire avant mardi soir.']);
    expect(run('2026-11-30', 20)).toEqual([]);
    expect(run('2026-12-01', 17)).toEqual([]);
    expect(run('2026-12-01', 18)).toEqual(['Dernier rappel : à faire avant ce soir.']);
    expect(run('2026-12-01', 19)).toEqual([]);
  });

  it('créneau du lundi manqué : rattrapé le mardi en journée, puis dernier rappel le soir', () => {
    // Passages réels des 21 et 22 décembre 2026 : lundi 17 h 52, mardi 0 h 34, mardi 15 h 59.
    let st: NotifyState = {};
    const run = (date: string, hour: number) => { const r = planAll(foodbag(), st, { date, hour }, URL); st = r.state; return r.notifications.map((n) => n.body); };
    expect(run('2026-12-21', 17)).toEqual([]);
    expect(run('2026-12-22', 0)).toEqual([]);
    expect(run('2026-12-22', 15)).toEqual(['À faire avant ce soir.']);
    expect(run('2026-12-22', 16)).toEqual([]);
    expect(run('2026-12-22', 20)).toEqual(['Dernier rappel : à faire avant ce soir.']);
    expect(run('2026-12-22', 21)).toEqual([]);
    expect(run('2026-12-23', 9)).toEqual([]);
  });

  it('les deux créneaux manqués : un seul rappel, le dernier', () => {
    expect(planAll(foodbag(), {}, { date: '2026-12-01', hour: 21 }, URL).notifications.map((n) => n.body)).toEqual(['Dernier rappel : à faire avant ce soir.']);
  });

  it('rien si la commande est déjà passée', () => {
    const doc = foodbag();
    doc.tasks[0] = { ...doc.tasks[0]!, lastDone: '2026-11-29', due: '2026-12-08' };
    expect(planAll(doc, {}, { date: '2026-11-30', hour: 19 }, URL).notifications).toHaveLength(0);
    expect(planAll(doc, {}, { date: '2026-12-01', hour: 18 }, URL).notifications).toHaveLength(0);
  });

  it("échéance manquée : rappels de la semaine suivante, lien vers l'onglet Repas", () => {
    const r = planAll(foodbag(), {}, { date: '2026-12-07', hour: 19 }, URL);
    expect(r.notifications).toHaveLength(1);
    expect(r.notifications[0]!.url).toBe(`${URL}#repas`);
  });
});

describe('rappels piscine', () => {
  const t = (level: 'ok' | 'possible' | 'soon' | 'urgent', name = 'Rallumer la lampe UV') => [{ id: 'uv', name, level, inDays: 2, reason: 'Eau à 11,6 °C.' }];

  it("notifie à « bientôt », de nouveau à « au plus vite », pas entre les deux", async () => {
    const { planPool } = await import('../../src/core/reminders.ts');
    let st: NotifyState = {};
    const step = (tasks: ReturnType<typeof t>) => { const r = planPool(tasks, st, '2026-04-01', URL); st = r.state; return r.notifications.map((n) => n.body); };
    expect(step(t('possible'))).toEqual([]);
    expect(step(t('soon'))).toEqual(["D'ici 2 jours : Eau à 11,6 °C."]);
    expect(step(t('soon'))).toEqual([]);
    expect(step(t('urgent'))).toEqual(['Au plus vite : Eau à 11,6 °C.']);
    expect(step(t('urgent'))).toEqual([]);
    expect(step(t('ok'))).toEqual([]);
    expect(st).toEqual({});
    expect(step(t('soon', 'Couper la lampe UV'))).toHaveLength(1);
  });
});
