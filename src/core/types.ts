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
  /** Pastille de l'icône après réception (nombre de choses à faire) ; absente : pastille inchangée. */
  appBadge?: number;
}

/** Mémoire des rappels déjà envoyés, pour ne jamais les répéter. */
export type NotifyState = Record<string, { lead?: ISODate; due?: ISODate; last?: ISODate; sent?: ISODate; level?: string; name?: string }>;

// ---------- Piscine et météo ----------

export type PumpMode = 'off' | '4h' | 'continuous';
export type UvMode = 'on' | 'off';

export interface PoolReading {
  date: ISODate;
  /** Température de l'eau mesurée au thermomètre, en °C. */
  waterC: number;
}

/** Seuils (°C, km/h), modifiables dans data/pool.json → settings. */
export interface PoolSettings {
  /** Nuit à cette température ou moins : couper la pompe. */
  frostC: number;
  /** Eau sous ce seuil : pompe 4 h/jour ; au-dessus : en continu. */
  pumpContinuousFromC: number;
  /** Lampe UV allumée à partir de ce seuil, coupée en dessous. */
  uvOnFromC: number;
  /** Début de saison (aspirateur, préfiltre toutes les 2 semaines). */
  seasonFromC: number;
  /** Nettoyage complet du filtre avant la saison. */
  filterCleanFromC: number;
  /** Surveillance des algues. */
  algaeWatchFromC: number;
  /** Risque d'algues élevé : traiter (Oxypond). */
  algaeTreatFromC: number;
  /** Brossage du mur sud (algues filamenteuses). */
  brushFromC: number;
  /** Air à partir de ce seuil : canicule. */
  heatAirC: number;
  /** Rafales à partir de ce seuil : vent fort. */
  windGustKmh: number;
}

/** Modèle de température de l'eau (recalé automatiquement par les relevés). */
export interface PoolModel {
  /** Part de l'écart air/eau rattrapée chaque jour (0–1). */
  k: number;
  /** °C d'équilibre ajoutés par MJ/m² d'ensoleillement journalier. */
  solarGain: number;
}

/** Opération réalisée sur la piscine, avec le temps passé. */
export interface PoolLogEntry {
  id: string;
  date: ISODate;
  /** Libellé stable servant au regroupement (ex. « Aspirateur »). */
  label: string;
  minutes: number;
  /** Tâche d'origine (programme ou remplacement), absente pour une opération libre. */
  taskId?: string;
}

export interface PoolDoc {
  version: number;
  /** Coordonnées arrondies (≈ 1 km) envoyées au service météo. */
  location: { lat: number; lon: number };
  settings: PoolSettings;
  model: PoolModel;
  equipment: { pump: PumpMode; uv: UvMode };
  readings: PoolReading[];
  /** Dernière réalisation de chaque tâche piscine. */
  done: Record<string, ISODate>;
  /** Journal du temps passé. */
  log: PoolLogEntry[];
}

export interface WeatherDay {
  date: ISODate;
  tMin: number;
  tMax: number;
  tMean: number;
  /** Rayonnement solaire du jour, MJ/m². */
  radiation: number;
  /** Rafale maximale, km/h. */
  gustMax: number;
}

export interface WeatherDoc {
  fetchedAt: string;
  days: WeatherDay[];
}
