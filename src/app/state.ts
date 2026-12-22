// État de l'app (signaux Preact) : une seule source de vérité, lue par les composants.
import { computed, signal } from '@preact/signals';
import { badgeCount } from '../core/badge.ts';
import { CONFIG } from '../core/config.ts';
import { todayIn } from '../core/dates.ts';
import type { LinkTarget, Tab } from '../core/links.ts';
import { emptyMeals, type Period } from '../core/meals.ts';
import { evaluatePool } from '../core/pool.ts';
import type { ISODate, MealsDoc, PoolDoc, PushSubscriptionRecord, TasksDoc, WeatherDoc } from '../core/types.ts';
import { parseMealsDoc, parsePoolDoc, parseTasksDoc, parseWeatherDoc } from '../core/validate.ts';
import { GitHubClient } from './services/github.ts';
import { KEYS, storage } from './services/storage.ts';
import type { NotifState } from './services/push.ts';

export { TABS, type Tab } from '../core/links.ts';
export const TAB_TITLES: Record<Tab, string> = { maison: 'Maison', piscine: 'Piscine', repas: 'Repas', stats: 'Statistiques' };

export const token = signal<string | null>(storage.get(KEYS.token));
export const client = computed(() => (token.value ? new GitHubClient(token.value) : null));

export const today = signal<ISODate>(todayIn(CONFIG.timeZone));
/** Nouveau jour alors que l'app est restée en mémoire : l'onglet Repas suit, s'il était sur « Aujourd'hui ». */
export const refreshToday = () => {
  const now = todayIn(CONFIG.timeZone);
  if (now === today.value) return;
  if (selectedDay.value === today.value) selectedDay.value = now;
  today.value = now;
};

export const tasks = signal<TasksDoc | null>(storage.getJson(KEYS.tasks, parseTasksDoc));
export const meals = signal<MealsDoc>(storage.getJson(KEYS.meals, parseMealsDoc) ?? emptyMeals());
export const subscriptions = signal<PushSubscriptionRecord[]>([]);
export const pool = signal<PoolDoc | null>(storage.getJson(KEYS.pool, parsePoolDoc));
export const weather = signal<WeatherDoc | null>(storage.getJson(KEYS.weather, parseWeatherDoc));
export const vapidKey = signal<string | null>(storage.get(KEYS.vapid));
export const notif = signal<NotifState | null>(null);

/** Programme d'entretien de la piscine du jour (recalculé quand les données, la météo ou la date changent). */
export const poolStatus = computed(() => (pool.value ? evaluatePool(pool.value, weather.value, today.value) : null));
/** Pastille de l'icône : même calcul que le script des rappels. */
export const appBadge = computed(() => badgeCount(tasks.value, poolStatus.value?.tasks ?? [], today.value));

/** Tâches en cours d'enregistrement : on ne peut pas les recocher avant la fin. */
export const saving = signal<ReadonlySet<string>>(new Set());
export const loadStatus = signal<{ text: string; error: boolean; at: Date | null }>({ text: '', error: false, at: null });
export const mealsSaveState = signal<'' | 'saving' | 'saved'>('');

export const tab = signal<Tab>('maison');
/** Sens du dernier changement d'onglet (1 : vers la droite de la barre), pour le glissé de la vue. */
export const tabDirection = signal<-1 | 0 | 1>(0);
/** Une nouvelle version attend le prochain retour au premier plan. */
export const updateReady = signal(false);
export const selectedDay = signal<ISODate>(today.value);
export const period = signal<Period>('7');

/** Incrémenté après « fait » / « annuler » pour animer le déplacement des lignes. */
export const listMoveTick = signal(0);

/** Tâche ouverte dans la feuille « Marquer comme fait ». */
export const openTaskId = signal<string | null>(null);
/** Feuilles de l'onglet Piscine. */
export const openPoolTaskId = signal<string | null>(null);
/** Lien de notification reçu avant le premier chargement des données : appliqué dès qu'elles arrivent. */
export const pendingLink = signal<LinkTarget | null>(null);
export const readingOpen = signal(false);
export const operationOpen = signal(false);
/** Statistiques : section affichée et période du temps piscine. */
export const statsSection = signal<'repas' | 'piscine'>('repas');
export const poolPeriod = signal<'week' | 'month' | 'year'>('week');
export const equipmentOpen = signal(false);
export const settingsOpen = signal(false);

export interface ToastData {
  id: number;
  text: string;
  error: boolean;
  action?: { label: string; run: () => void };
  duration: number;
}
export const toast = signal<ToastData | null>(null);
let toastId = 0;
export function showToast(text: string, opts: { error?: boolean; action?: ToastData['action']; duration?: number } = {}) {
  toast.value = { id: ++toastId, text, error: opts.error ?? false, duration: opts.duration ?? (opts.action ? 6000 : 4500), ...(opts.action ? { action: opts.action } : {}) };
}
