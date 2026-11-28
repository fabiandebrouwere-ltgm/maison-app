// Règles métier des tâches : statut, échéance suivante, état de la commande hebdomadaire.
import { addMonths, daysBetween, plural, shiftDays, shortDate, weeklyDue } from './dates.ts';
import type { ISODate, MonthlyTask, Task, TasksDoc, WeeklyTask } from './types.ts';

export const DEFAULT_LEAD_DAYS = 14;
export const DEFAULT_REPEAT_DAYS = 3;

export const isWeekly = (t: Task): t is WeeklyTask => t.recurrence === 'weekly';
export const isMonthly = (t: Task): t is MonthlyTask => !isWeekly(t);

/** Tâche de la piscine (catégorie « Piscine ») : affichée dans l'onglet Piscine, pas dans Maison. */
export const isPoolTask = (t: Task): boolean => (t.category ?? '').trim().toLowerCase() === 'piscine';

export const leadDaysOf = (doc: TasksDoc | null | undefined) => doc?.reminders?.leadDays ?? DEFAULT_LEAD_DAYS;

/** Échéance suivante quand la tâche est faite le `date`. */
export function nextDue(t: Task, date: ISODate): ISODate {
  if (isWeekly(t)) return shiftDays(weeklyDue(t.due, date), 7);
  return addMonths(date, t.intervalMonths);
}

/** Échéance effective aujourd'hui (les tâches hebdo manquées glissent à la semaine suivante). */
export const effectiveDue = (t: Task, today: ISODate): ISODate => (isWeekly(t) ? weeklyDue(t.due, today) : t.due);

export type StatusKind = 'late' | 'soon' | 'ok';
export interface TaskStatus {
  kind: StatusKind;
  /** Jours restants (négatif = retard). */
  days: number;
  text: string;
}

export function statusOf(t: Task, today: ISODate, leadDays = DEFAULT_LEAD_DAYS): TaskStatus {
  const due = effectiveDue(t, today);
  const days = daysBetween(today, due);
  if (days < 0) return { kind: 'late', days, text: `En retard de ${plural(-days, 'jour')}` };
  if (days === 0) return { kind: 'late', days, text: "À faire aujourd'hui" };
  if (days <= leadDays) return { kind: 'soon', days, text: `Dans ${plural(days, 'jour')}` };
  return { kind: 'ok', days, text: `Avant le ${shortDate(due)}` };
}

/** « 12 jours », « 4 mois », « 2 ans ». */
export function relativeDuration(days: number): string {
  if (days < 45) return plural(days, 'jour');
  if (days < 365 * 1.5) return `${Math.round(days / 30.44)} mois`;
  return plural(Math.round(days / 365.25), 'an');
}

export function frequencyLabel(t: Task): string {
  if (isWeekly(t)) return 'Toutes les semaines';
  const m = t.intervalMonths;
  if (m % 12 === 0) return m === 12 ? 'Tous les ans' : `Tous les ${m / 12} ans`;
  return `Tous les ${m} mois`;
}

/** Part de l'intervalle qui reste avant l'échéance (1 = vient d'être fait, 0 = échéance). */
export function remainingFraction(t: MonthlyTask, today: ISODate): number {
  const start = t.lastDone ?? addMonths(t.due, -t.intervalMonths);
  const span = Math.max(1, daysBetween(start, t.due));
  const days = daysBetween(today, t.due);
  if (days <= 0) return 1;
  return Math.min(1, Math.max(0.02, days / span));
}

export interface WeeklyState {
  task: WeeklyTask;
  due: ISODate;
  days: number;
  /** Déjà cochée pour l'échéance en cours. */
  done: boolean;
  /** À faire aujourd'hui ou demain. */
  urgent: boolean;
}

export function weeklyState(doc: TasksDoc | null | undefined, today: ISODate): WeeklyState | null {
  const task = doc?.tasks.find(isWeekly);
  if (!task) return null;
  const due = weeklyDue(task.due, today);
  const days = daysBetween(today, due);
  const done = days >= 7;
  return { task, due, days, done, urgent: !done && days <= 1 };
}

/** Applique « fait le `date` » à une tâche du document (retourne un nouveau document). */
export function markDone(doc: TasksDoc, id: string, date: ISODate): TasksDoc {
  return {
    ...doc,
    tasks: doc.tasks.map((t) => (t.id === id ? { ...t, lastDone: date, due: nextDue(t, date) } : t)),
  };
}

/** Restaure lastDone/due (annulation). */
export function restore(doc: TasksDoc, id: string, before: { lastDone: ISODate | null; due: ISODate }): TasksDoc {
  return { ...doc, tasks: doc.tasks.map((t) => (t.id === id ? { ...t, ...before } : t)) };
}
