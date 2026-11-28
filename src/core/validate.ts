// Validation des fichiers JSON lus dans le repo : une donnée corrompue produit une erreur claire
// au lieu d'un plantage ou d'un affichage incohérent.
import { isISODate } from './dates.ts';
import type { DayMeals, Meal, MealsDoc, PushSubscriptionRecord, Task, TasksDoc } from './types.ts';

export class DataError extends Error {
  override name = 'DataError';
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function fail(where: string, what: string): never {
  throw new DataError(`${where} : ${what}`);
}

function parseTask(v: unknown, i: number): Task {
  const where = `tasks.json, tâche n° ${i + 1}`;
  if (!isObj(v)) fail(where, 'objet attendu');
  if (!str(v.id, 60) || !/^[a-z0-9-]+$/.test(v.id)) fail(where, 'id invalide (minuscules, chiffres, tirets)');
  if (!str(v.name)) fail(where, 'nom manquant');
  if (v.category !== undefined && !str(v.category, 60)) fail(where, 'catégorie invalide');
  if (!isISODate(v.due)) fail(where, 'échéance invalide (AAAA-MM-JJ)');
  if (v.lastDone !== null && v.lastDone !== undefined && !isISODate(v.lastDone)) fail(where, 'lastDone invalide');
  const base = { id: v.id, name: v.name, category: v.category as string | undefined, due: v.due, lastDone: (v.lastDone ?? null) as string | null };

  if (v.recurrence === 'weekly') {
    if (!int(v.dueWeekday, 0, 6)) fail(where, 'dueWeekday doit être entre 0 et 6');
    if (!Array.isArray(v.remindAt)) fail(where, 'remindAt manquant');
    const remindAt = v.remindAt.map((s, j) => {
      if (!isObj(s) || !int(s.weekday, 0, 6) || !int(s.hour, 0, 23)) fail(where, `créneau ${j + 1} invalide`);
      return { weekday: s.weekday as number, hour: s.hour as number };
    });
    if (v.dueLabel !== undefined && !str(v.dueLabel, 60)) fail(where, 'dueLabel invalide');
    return { ...base, recurrence: 'weekly', dueWeekday: v.dueWeekday, dueLabel: v.dueLabel as string | undefined, remindAt };
  }
  if (v.recurrence !== undefined && v.recurrence !== 'monthly') fail(where, `recurrence inconnue « ${String(v.recurrence)} »`);
  if (!int(v.intervalMonths, 1, 240)) fail(where, 'intervalMonths doit être un entier entre 1 et 240');
  return { ...base, intervalMonths: v.intervalMonths };
}

export function parseTasksDoc(v: unknown): TasksDoc {
  if (!isObj(v) || !Array.isArray(v.tasks)) fail('tasks.json', 'liste « tasks » manquante');
  const tasks = v.tasks.map(parseTask);
  const ids = new Set<string>();
  for (const t of tasks) {
    if (ids.has(t.id)) fail('tasks.json', `id en double « ${t.id} »`);
    ids.add(t.id);
  }
  const r = isObj(v.reminders) ? v.reminders : {};
  const reminders = {
    ...(int(r.leadDays, 0, 365) ? { leadDays: r.leadDays } : {}),
    ...(int(r.repeatOverdueDays, 1, 365) ? { repeatOverdueDays: r.repeatOverdueDays } : {}),
  };
  return {
    version: int(v.version, 1, 99) ? v.version : 1,
    ...(str(v.timezone, 60) ? { timezone: v.timezone } : {}),
    reminders,
    tasks,
  };
}

function parseMeal(v: unknown, where: string): Meal {
  if (!isObj(v) || (v.by !== 'me' && v.by !== 'other' && v.by !== 'na')) fail(where, 'by doit valoir me, other ou na');
  return v.foodbag === true && v.by !== 'na' ? { by: v.by, foodbag: true } : { by: v.by };
}

export function parseMealsDoc(v: unknown): MealsDoc {
  if (v === null || v === undefined) return { version: 1, days: {} };
  if (!isObj(v) || !isObj(v.days)) fail('meals.json', 'objet « days » manquant');
  const days: Record<string, DayMeals> = {};
  for (const [date, day] of Object.entries(v.days)) {
    if (!isISODate(date)) fail('meals.json', `date invalide « ${date} »`);
    if (!isObj(day)) fail('meals.json', `jour ${date} invalide`);
    const out: DayMeals = {};
    for (const key of ['breakfast', 'lunch', 'dinner'] as const) {
      if (day[key] !== undefined) out[key] = parseMeal(day[key], `meals.json, ${date} ${key}`);
    }
    if (Object.keys(out).length) days[date] = out;
  }
  return { version: 1, days };
}

export function parseSubscriptions(v: unknown): PushSubscriptionRecord[] {
  if (v === null || v === undefined) return [];
  if (!Array.isArray(v)) fail('subscriptions.json', 'liste attendue');
  return v.filter((s): s is PushSubscriptionRecord =>
    isObj(s) && str(s.endpoint, 2000) && s.endpoint.startsWith('https://')
    && isObj(s.keys) && str(s.keys.p256dh, 200) && str(s.keys.auth, 200));
}

export function parseVapidPublic(v: unknown): string | null {
  return isObj(v) && str(v.publicKey, 200) && /^[A-Za-z0-9_-]+$/.test(v.publicKey) ? v.publicKey : null;
}
