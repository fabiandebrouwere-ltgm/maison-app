// Calculs de dates sur des chaînes 'YYYY-MM-DD', en UTC pour ignorer l'heure d'été.
import type { ISODate } from './types.ts';

const DAY_MS = 86_400_000;

export const isISODate = (v: unknown): v is ISODate =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toUtc(v));

export function toUtc(iso: ISODate): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

const fromUtc = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

/** Date du jour dans un fuseau donné. */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Date, jour de la semaine (0 = dimanche) et heure locales dans un fuseau. */
export function localNow(timeZone: string, now: Date = new Date()): { date: ISODate; weekday: number; hour: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const days: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { date: `${parts.year}-${parts.month}-${parts.day}`, weekday: days[parts.weekday ?? ''] ?? 0, hour: Number(parts.hour) };
}

/** Jours de `from` à `to` (positif si `to` est après). */
export const daysBetween = (from: ISODate, to: ISODate): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

export const shiftDays = (iso: ISODate, n: number): ISODate => fromUtc(toUtc(iso) + n * DAY_MS);

/** Ajoute des mois ; un jour inexistant (31 → février) devient le dernier jour du mois. */
export function addMonths(iso: ISODate, months: number): ISODate {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return fromUtc(target.getTime());
}

/** 0 = dimanche. */
export const weekdayOf = (iso: ISODate): number => new Date(toUtc(iso)).getUTCDay();

/** Lundi de la semaine contenant `iso`. */
export const mondayOf = (iso: ISODate): ISODate => shiftDays(iso, -((weekdayOf(iso) + 6) % 7));

/** Échéance hebdomadaire courante : une échéance passée sans être cochée glisse à la semaine suivante. */
export function weeklyDue(due: ISODate, ref: ISODate): ISODate {
  let d = due;
  while (d < ref) d = shiftDays(d, 7);
  return d;
}

// ---------- affichage en français ----------

/** « 1 décembre » → « 1er décembre », y compris après un jour de semaine. */
export const withFirst = (txt: string): string => txt.replace(/(^|\s)1 /, '$11er ');

export const formatFr = (iso: ISODate, opts: Intl.DateTimeFormatOptions): string =>
  withFirst(new Intl.DateTimeFormat('fr-BE', { ...opts, timeZone: 'UTC' }).format(new Date(toUtc(iso))));

export const longDate = (iso: ISODate) => formatFr(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (iso: ISODate) => formatFr(iso, { day: 'numeric', month: 'short', year: 'numeric' });
/** 10/04/2027 */
export const numericDate = (iso: ISODate) => iso.split('-').reverse().join('/');

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${n} ${n > 1 ? pluralForm : singular}`;
