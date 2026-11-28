// Temps passé à l'entretien de la piscine : journal et totaux par semaine, mois, année.
import { formatFr, mondayOf, shiftDays } from './dates.ts';
import type { ISODate, PoolDoc, PoolLogEntry } from './types.ts';

/** Libellés stables des tâches du programme (le nom affiché d'une tâche peut varier : « Couper la pompe »…). */
export const POOL_OPERATION_LABELS: Record<string, string> = {
  pompe: 'Pompe',
  uv: 'Lampe UV',
  'filtre-saison': 'Nettoyage du filtre',
  aspirateur: 'Aspirateur',
  prefiltre: 'Préfiltre',
  algues: 'Algues',
  brossage: 'Brossage du mur sud',
  releve: 'Relevé de température',
  mobilier: 'Mobilier de jardin',
};

/** Durées proposées en un toucher (minutes). */
export const QUICK_DURATIONS = [5, 10, 15, 30, 45, 60, 90] as const;

export const labelForTask = (taskId: string, fallback: string) => POOL_OPERATION_LABELS[taskId] ?? fallback;

export function addLogEntry(pool: PoolDoc, entry: PoolLogEntry): PoolDoc {
  return { ...pool, log: [...pool.log.filter((e) => e.id !== entry.id), entry].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) };
}

export function removeLogEntry(pool: PoolDoc, id: string): PoolDoc {
  return { ...pool, log: pool.log.filter((e) => e.id !== id) };
}

/** « 45 min », « 1 h », « 2 h 15 ». */
export function formatMinutes(total: number): string {
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

export type TimePeriod = 'week' | 'month' | 'year';

/** Début de la période contenant `iso` (semaine du lundi, mois, année civile). */
export function periodStart(iso: ISODate, period: TimePeriod): ISODate {
  if (period === 'week') return mondayOf(iso);
  if (period === 'month') return `${iso.slice(0, 7)}-01`;
  return `${iso.slice(0, 4)}-01-01`;
}

/** Début de la période précédente. */
export function previousStart(start: ISODate, period: TimePeriod): ISODate {
  if (period === 'week') return shiftDays(start, -7);
  const [y, m] = start.split('-').map(Number) as [number, number];
  if (period === 'month') return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
  return `${y - 1}-01-01`;
}

const periodLabel = (start: ISODate, period: TimePeriod): string => {
  if (period === 'week') return formatFr(start, { day: 'numeric', month: 'short' });
  if (period === 'month') return formatFr(start, { month: 'short' });
  return start.slice(0, 4);
};

export interface TimeStats {
  /** Minutes de la période en cours. */
  current: number;
  previous: number;
  /** Périodes récentes, la plus ancienne d'abord, la dernière est la période en cours. */
  history: Array<{ start: ISODate; label: string; minutes: number }>;
  /** Répartition de la période en cours, du plus long au plus court. */
  byOperation: Array<{ label: string; minutes: number; count: number }>;
  entries: PoolLogEntry[];
}

const HISTORY_LENGTH: Record<TimePeriod, number> = { week: 8, month: 12, year: 5 };

export function timeStats(log: PoolLogEntry[], period: TimePeriod, today: ISODate): TimeStats {
  const valid = log.filter((e) => e.date <= today);
  const starts: ISODate[] = [periodStart(today, period)];
  for (let i = 1; i < HISTORY_LENGTH[period]; i++) starts.unshift(previousStart(starts[0]!, period));
  const sumFrom = (start: ISODate) => valid.filter((e) => periodStart(e.date, period) === start).reduce((s, e) => s + e.minutes, 0);

  const current = starts.at(-1)!;
  const inCurrent = valid.filter((e) => periodStart(e.date, period) === current);
  const groups = new Map<string, { label: string; minutes: number; count: number }>();
  for (const e of inCurrent) {
    const g = groups.get(e.label) ?? { label: e.label, minutes: 0, count: 0 };
    g.minutes += e.minutes;
    g.count++;
    groups.set(e.label, g);
  }
  return {
    current: sumFrom(current),
    previous: sumFrom(previousStart(current, period)),
    history: starts.map((s) => ({ start: s, label: periodLabel(s, period), minutes: sumFrom(s) })),
    byOperation: [...groups.values()].sort((a, b) => b.minutes - a.minutes),
    entries: inCurrent.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
  };
}

/** Identifiant unique d'une opération (horodatage + aléa, sans dépendance). */
export const newLogId = (now = Date.now(), rand = Math.random()) => `${now.toString(36)}-${Math.floor(rand * 36 ** 4).toString(36)}`;
