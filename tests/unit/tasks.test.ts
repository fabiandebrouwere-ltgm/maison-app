import { describe, expect, it } from 'vitest';
import { frequencyLabel, isPoolTask, markDone, nextDue, relativeDuration, remainingFraction, restore, statusOf, weeklyState } from '../../src/core/tasks.ts';
import type { MonthlyTask, TasksDoc, WeeklyTask } from '../../src/core/types.ts';

const nv30: MonthlyTask = { id: 'nv30', name: 'Cartouche NV30', intervalMonths: 6, lastDone: '2026-10-10', due: '2027-04-10' };
const foodbag: WeeklyTask = {
  id: 'foodbag', name: 'Commander Foodbag', category: 'Repas', recurrence: 'weekly', dueWeekday: 2, dueLabel: 'mardi soir',
  remindAt: [{ weekday: 1, hour: 19 }, { weekday: 2, hour: 18 }], lastDone: null, due: '2026-12-01',
};
const doc: TasksDoc = { version: 1, tasks: [nv30, foodbag] };

describe('tâches', () => {
  it('statut : ok, bientôt, aujourd\'hui, en retard', () => {
    expect(statusOf(nv30, '2026-11-28')).toMatchObject({ kind: 'ok', text: 'Avant le 10 avr. 2027' });
    expect(statusOf(nv30, '2027-04-02')).toMatchObject({ kind: 'soon', days: 8, text: 'Dans 8 jours' });
    expect(statusOf(nv30, '2027-04-09')).toMatchObject({ kind: 'soon', text: 'Dans 1 jour' });
    expect(statusOf(nv30, '2027-04-10')).toMatchObject({ kind: 'late', text: "À faire aujourd'hui" });
    expect(statusOf(nv30, '2027-04-13')).toMatchObject({ kind: 'late', days: -3, text: 'En retard de 3 jours' });
  });

  it('échéance suivante : mensuelle depuis la date réelle, hebdo +7 jours', () => {
    expect(nextDue(nv30, '2027-04-15')).toBe('2027-10-15');
    expect(nextDue(foodbag, '2026-11-29')).toBe('2026-12-08');
    expect(nextDue(foodbag, '2026-12-01')).toBe('2026-12-08');
    expect(nextDue(foodbag, '2026-12-03')).toBe('2026-12-15'); // échéance du 1er manquée
  });

  it('markDone puis restore', () => {
    const after = markDone(doc, 'nv30', '2026-11-28');
    expect(after.tasks[0]).toMatchObject({ lastDone: '2026-11-28', due: '2027-05-28' });
    expect(doc.tasks[0]).toBe(nv30); // immuable
    expect(restore(after, 'nv30', { lastDone: nv30.lastDone, due: nv30.due }).tasks[0]).toMatchObject(nv30);
  });

  it('commande hebdo : à faire, urgente, faite', () => {
    expect(weeklyState(doc, '2026-11-28')).toMatchObject({ due: '2026-12-01', days: 3, done: false, urgent: false });
    expect(weeklyState(doc, '2026-11-30')).toMatchObject({ urgent: true });
    const ordered = markDone(doc, 'foodbag', '2026-11-29');
    expect(weeklyState(ordered, '2026-11-30')).toMatchObject({ due: '2026-12-08', done: true, urgent: false });
    expect(weeklyState(ordered, '2026-12-02')).toMatchObject({ done: false, days: 6 });
  });

  it('libellés', () => {
    expect(relativeDuration(12)).toBe('12 jours');
    expect(relativeDuration(133)).toBe('4 mois');
    expect(relativeDuration(800)).toBe('2 ans');
    expect(frequencyLabel(nv30)).toBe('Tous les 6 mois');
    expect(frequencyLabel({ ...nv30, intervalMonths: 24 })).toBe('Tous les 2 ans');
    expect(frequencyLabel(foodbag)).toBe('Toutes les semaines');
  });

  it("anneau : part restante de l'intervalle", () => {
    expect(remainingFraction(nv30, '2026-10-10')).toBe(1);
    expect(remainingFraction(nv30, '2027-01-08')).toBeCloseTo(0.5, 1);
    expect(remainingFraction(nv30, '2027-04-20')).toBe(1); // en retard : cercle plein
  });
});

describe('tâches de la piscine', () => {
  it('reconnues à leur catégorie, quelle que soit la casse', () => {
    expect(isPoolTask({ ...nv30, category: 'Piscine' })).toBe(true);
    expect(isPoolTask({ ...nv30, category: ' piscine ' })).toBe(true);
    expect(isPoolTask({ ...nv30, category: 'Eau de pluie' })).toBe(false);
    expect(isPoolTask(nv30)).toBe(false);
  });
});
