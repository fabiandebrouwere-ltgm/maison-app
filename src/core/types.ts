// Modèle de données partagé par l'app (navigateur) et les rappels (GitHub Actions).
// Les fichiers JSON vivent dans le repo privé `maison-app-private`, dossier data/.

/** Date calendaire au format 'YYYY-MM-DD', sans heure ni fuseau. */
export type ISODate = string;

export interface ReminderRules {
  /** Nombre de jours avant l'échéance pour le premier rappel (défaut 14). */
  leadDays?: number;
  /** En retard : un rappel tous les N jours (défaut 3). */
  repeatOverdueDays?: number;
}

/** Créneau de rappel hebdomadaire. `weekday` : 0 = dimanche … 6 = samedi ; heure de Bruxelles. */
export interface WeeklySlot {
  weekday: number;
  hour: number;
}

interface TaskBase {
  id: string;
  name: string;
  category?: string;
  lastDone: ISODate | null;
  due: ISODate;
}

/** Tâche qui revient tous les N mois (filtres, lampes, chaussures…). */
export interface MonthlyTask extends TaskBase {
  recurrence?: 'monthly';
  intervalMonths: number;
}

/** Tâche qui revient chaque semaine avant un jour donné (commande Foodbag). */
export interface WeeklyTask extends TaskBase {
  recurrence: 'weekly';
  /** Jour de l'échéance (0 = dimanche). */
  dueWeekday: number;
  /** Libellé affiché, ex. « mardi soir ». */
  dueLabel?: string;
  remindAt: WeeklySlot[];
}

export type Task = MonthlyTask | WeeklyTask;

export interface TasksDoc {
  version: number;
  timezone?: string;
  reminders?: ReminderRules;
  tasks: Task[];
}

export type MealKey = 'breakfast' | 'lunch' | 'dinner';
/** Qui a préparé : moi, quelqu'un d'autre, ou N.A. (resto, invité…). */
export type By = 'me' | 'other' | 'na';

export interface Meal {
  by: By;
  /** Repas Foodbag (plus long à préparer). Jamais vrai pour `na`. */
  foodbag?: true;
}

export type DayMeals = Partial<Record<MealKey, Meal>>;

export interface MealsDoc {
  version: number;
  days: Record<ISODate, DayMeals>;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  device?: string;
  addedAt?: ISODate;
}

export interface PushMessage {
  title: string;
  body: string;
  tag: string;
  url: string;
}

/** Mémoire des rappels déjà envoyés, pour ne jamais les répéter. */
export type NotifyState = Record<string, { lead?: ISODate; due?: ISODate; last?: ISODate; sent?: ISODate }>;
