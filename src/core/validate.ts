// Validation des fichiers JSON lus dans le repo : une donnée corrompue produit une erreur claire
// au lieu d'un plantage ou d'un affichage incohérent.
import { isISODate } from './dates.ts';
import { DEFAULT_MODEL, DEFAULT_SETTINGS } from './pool.ts';
import type { DayMeals, Meal, MealsDoc, PoolDoc, PoolLogEntry, PoolReading, PushSubscriptionRecord, Task, TasksDoc, WeatherDay, WeatherDoc } from './types.ts';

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

// ---------- piscine et météo ----------

const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function parsePoolDoc(v: unknown): PoolDoc | null {
  if (v === null || v === undefined) return null;
  const where = 'pool.json';
  if (!isObj(v)) fail(where, 'objet attendu');
  const loc = isObj(v.location) ? v.location : null;
  if (!loc || !num(loc.lat, -90, 90) || !num(loc.lon, -180, 180)) fail(where, 'location { lat, lon } invalide');

  const settings = { ...DEFAULT_SETTINGS };
  if (isObj(v.settings)) {
    for (const k of Object.keys(DEFAULT_SETTINGS) as Array<keyof typeof DEFAULT_SETTINGS>) {
      const x = v.settings[k];
      if (x !== undefined) {
        if (!num(x, -30, 200)) fail(where, `réglage ${k} invalide`);
        settings[k] = x;
      }
    }
  }
  const model = { ...DEFAULT_MODEL };
  if (isObj(v.model)) {
    if (v.model.k !== undefined) { if (!num(v.model.k, 0.01, 1)) fail(where, 'model.k doit être entre 0,01 et 1'); model.k = v.model.k; }
    if (v.model.solarGain !== undefined) { if (!num(v.model.solarGain, 0, 2)) fail(where, 'model.solarGain invalide'); model.solarGain = v.model.solarGain; }
  }

  const eq = isObj(v.equipment) ? v.equipment : {};
  const pump = eq.pump === 'off' || eq.pump === '4h' || eq.pump === 'continuous' ? eq.pump : fail(where, 'equipment.pump : off, 4h ou continuous');
  const uv = eq.uv === 'on' || eq.uv === 'off' ? eq.uv : fail(where, 'equipment.uv : on ou off');

  const readings: PoolReading[] = (Array.isArray(v.readings) ? v.readings : []).map((r, i) => {
    if (!isObj(r) || !isISODate(r.date) || !num(r.waterC, -5, 45)) fail(where, `relevé n° ${i + 1} invalide (date AAAA-MM-JJ, waterC entre -5 et 45)`);
    return { date: r.date, waterC: r.waterC };
  });

  const done: Record<string, string> = {};
  if (isObj(v.done)) {
    for (const [k, d] of Object.entries(v.done)) {
      if (!/^[a-z0-9-]{1,40}$/.test(k) || !isISODate(d)) fail(where, `done.${k} invalide`);
      done[k] = d;
    }
  }
  const log: PoolLogEntry[] = (Array.isArray(v.log) ? v.log : []).map((e, i) => {
    if (!isObj(e) || !str(e.id, 40) || !/^[A-Za-z0-9-]+$/.test(e.id) || !isISODate(e.date) || !str(e.label, 80) || !int(e.minutes, 1, 1440)) {
      fail(where, `opération n° ${i + 1} du journal invalide (id, date, label, minutes entre 1 et 1440)`);
    }
    if (e.taskId !== undefined && !(str(e.taskId, 60) && /^[a-z0-9-]+$/.test(e.taskId))) fail(where, `opération n° ${i + 1} : taskId invalide`);
    return { id: e.id, date: e.date, label: e.label, minutes: e.minutes, ...(e.taskId !== undefined ? { taskId: e.taskId as string } : {}) };
  });
  return { version: 1, location: { lat: loc.lat as number, lon: loc.lon as number }, settings, model, equipment: { pump, uv }, readings, done, log };
}

export function parseWeatherDoc(v: unknown): WeatherDoc | null {
  if (v === null || v === undefined) return null;
  if (!isObj(v) || !Array.isArray(v.days)) fail('weather.json', 'liste « days » manquante');
  const days: WeatherDay[] = v.days.filter((d): d is WeatherDay =>
    isObj(d) && isISODate(d.date) && num(d.tMin, -60, 60) && num(d.tMax, -60, 60) && num(d.tMean, -60, 60)
    && num(d.radiation, 0, 50) && num(d.gustMax, 0, 400));
  return { fetchedAt: typeof v.fetchedAt === 'string' ? v.fetchedAt : '', days };
}
