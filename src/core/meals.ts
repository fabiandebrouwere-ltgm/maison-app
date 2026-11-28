// Saisie des repas et statistiques. Fonctions pures.
import { daysBetween, shiftDays } from './dates.ts';
import type { By, DayMeals, ISODate, Meal, MealKey, MealsDoc } from './types.ts';

export const MEALS: ReadonlyArray<{ key: MealKey; label: string }> = [
  { key: 'breakfast', label: 'Petit-déj' },
  { key: 'lunch', label: 'Midi' },
  { key: 'dinner', label: 'Soir' },
];

export const BY_LABEL: Record<By, string> = { me: 'Moi', other: 'Autre', na: 'N.A.' };
export const BY_LONG: Record<By, string> = { me: 'Moi', other: "Quelqu'un d'autre", na: 'N.A., resto ou invité' };

export const emptyMeals = (): MealsDoc => ({ version: 1, days: {} });

/** Choix « qui a préparé » : toucher le choix déjà sélectionné l'efface ; N.A. retire Foodbag. */
export function chooseBy(cur: Meal | undefined, by: By): Meal | undefined {
  if (cur?.by === by) return undefined;
  return by !== 'na' && cur?.foodbag ? { by, foodbag: true } : { by };
}

/** Bouton Foodbag : sans choix préalable on suppose « Moi » ; impossible pour N.A. */
export function toggleFoodbag(cur: Meal | undefined): Meal | undefined {
  if (cur?.by === 'na') return cur;
  const by = cur?.by ?? 'me';
  return cur?.foodbag ? { by } : { by, foodbag: true };
}

/** Remplace un repas d'un jour ; supprime le jour s'il devient vide. */
export function setMeal(doc: MealsDoc, date: ISODate, key: MealKey, meal: Meal | undefined): MealsDoc {
  const day: DayMeals = { ...(doc.days[date] ?? {}) };
  if (meal) day[key] = meal; else delete day[key];
  const days = { ...doc.days };
  if (Object.keys(day).length) days[date] = day; else delete days[date];
  return { ...doc, days };
}

/** Fusionne des jours modifiés localement dans la version distante (les saisies locales gardent la main). */
export function mergeDays(remote: MealsDoc, local: MealsDoc, dates: Iterable<ISODate>): MealsDoc {
  const days = { ...remote.days };
  for (const d of dates) {
    const v = local.days[d];
    if (v && Object.keys(v).length) days[d] = v; else delete days[d];
  }
  return { ...remote, days };
}

export type Period = '7' | '30' | 'all';

export interface Counts {
  me: number;
  other: number;
  na: number;
  fbMe: number;
  fbOther: number;
}

export interface MealStats {
  byMeal: Record<MealKey, Counts>;
  all: Counts;
  /** Repas saisis / possibles sur la période. */
  logged: number;
  possible: number;
  start: ISODate;
  end: ISODate;
}

const zero = (): Counts => ({ me: 0, other: 0, na: 0, fbMe: 0, fbOther: 0 });

export function computeStats(doc: MealsDoc, period: Period, today: ISODate): MealStats {
  const loggedDates = Object.keys(doc.days).filter((d) => d <= today).sort();
  const start = period === 'all' ? (loggedDates[0] ?? today) : shiftDays(today, -(Number(period) - 1));
  const byMeal: Record<MealKey, Counts> = { breakfast: zero(), lunch: zero(), dinner: zero() };

  for (const d of loggedDates) {
    if (d < start) continue;
    const day = doc.days[d] ?? {};
    for (const { key } of MEALS) {
      const m = day[key];
      if (!m) continue;
      const c = byMeal[key];
      c[m.by]++;
      if (m.foodbag && m.by === 'me') c.fbMe++;
      if (m.foodbag && m.by === 'other') c.fbOther++;
    }
  }
  const all = zero();
  for (const c of Object.values(byMeal)) {
    all.me += c.me; all.other += c.other; all.na += c.na; all.fbMe += c.fbMe; all.fbOther += c.fbOther;
  }
  return {
    byMeal,
    all,
    logged: all.me + all.other + all.na,
    possible: (daysBetween(start, today) + 1) * MEALS.length,
    start,
    end: today,
  };
}

/** Part des repas Foodbag préparés par moi (null si aucun). */
export const foodbagShare = (c: Counts): number | null => (c.fbMe + c.fbOther ? c.fbMe / (c.fbMe + c.fbOther) : null);
/** Part des repas préparés par moi, N.A. exclus (null si aucun). */
export const cookedShare = (c: Counts): number | null => (c.me + c.other ? c.me / (c.me + c.other) : null);
