// Actions de l'app : lecture/écriture des données, avec mise à jour optimiste et annulation.
import { batch } from '@preact/signals';
import { CONFIG } from '../core/config.ts';
import { shiftDays, shortDate } from '../core/dates.ts';
import { chooseBy, emptyMeals, mergeDays, setMeal, toggleFoodbag } from '../core/meals.ts';
import { isWeekly, markDone, restore } from '../core/tasks.ts';
import type { By, ISODate, MealKey } from '../core/types.ts';
import { parseMealsDoc, parseSubscriptions, parseTasksDoc, parseVapidPublic } from '../core/validate.ts';
import { explainError, GitHubClient, GitHubError } from './services/github.ts';
import { notifState, subscribe } from './services/push.ts';
import { KEYS, storage } from './services/storage.ts';
import {
  client, listMoveTick, loadStatus, meals, mealsSaveState, notif, refreshToday, saving, showToast,
  subscriptions, tasks, today, token, vapidKey,
} from './state.ts';

const requireClient = () => {
  const c = client.value;
  if (!c) throw new Error('Non connecté.');
  return c;
};

// ---------- connexion ----------

export async function signIn(newToken: string): Promise<void> {
  await new GitHubClient(newToken).check();
  storage.set(KEYS.token, newToken);
  token.value = newToken;
  await load();
}

export function signOut(): void {
  storage.clear();
  batch(() => {
    token.value = null;
    tasks.value = null;
    meals.value = emptyMeals();
    subscriptions.value = [];
    vapidKey.value = null;
  });
}

// ---------- chargement ----------

export async function load(): Promise<void> {
  const c = client.value;
  if (!c) return;
  refreshToday();
  try {
    await flushMeals();
    const [t, m, s, v] = await Promise.all([
      c.readJson(CONFIG.paths.tasks, parseTasksDoc),
      c.readJson(CONFIG.paths.meals, parseMealsDoc),
      c.readJson(CONFIG.paths.subscriptions, parseSubscriptions),
      c.readJson(CONFIG.paths.vapid, parseVapidPublic),
    ]);
    batch(() => {
      tasks.value = t.data;
      meals.value = mergeDays(m.data, meals.value, pendingDays);
      subscriptions.value = s.data;
      if (v.data) vapidKey.value = v.data;
      loadStatus.value = { text: '', error: false, at: new Date() };
    });
    storage.setJson(KEYS.tasks, t.data);
    storage.setJson(KEYS.meals, meals.value);
    if (v.data) storage.set(KEYS.vapid, v.data);
  } catch (e) {
    loadStatus.value = { text: explainError(e), error: true, at: loadStatus.value.at };
    if (e instanceof GitHubError && e.status === 401) signOut();
  }
  void refreshNotif();
}

// ---------- tâches ----------

function setSaving(id: string, on: boolean) {
  const next = new Set(saving.value);
  if (on) next.add(id); else next.delete(id);
  saving.value = next;
}

export async function markTaskDone(id: string, date: ISODate): Promise<void> {
  const doc = tasks.value;
  const task = doc?.tasks.find((t) => t.id === id);
  if (!doc || !task || saving.value.has(id)) return;
  if (date > today.value) { showToast('La date ne peut pas être dans le futur.', { error: true }); return; }
  const before = { lastDone: task.lastDone, due: task.due };

  // Mise à jour immédiate à l'écran, puis enregistrement.
  const optimistic = markDone(doc, id, date);
  batch(() => { tasks.value = optimistic; setSaving(id, true); listMoveTick.value++; });
  try {
    const saved = await requireClient().updateJson(CONFIG.paths.tasks, parseTasksDoc, (cur) => markDone(cur, id, date), `App : ${id} fait le ${date}`);
    tasks.value = saved;
    storage.setJson(KEYS.tasks, saved);
    const next = saved.tasks.find((t) => t.id === id)?.due ?? '';
    showToast(isWeekly(task) ? `${task.name} : fait. Prochaine commande avant le ${shortDate(next)}.` : `${task.name} : fait. Prochaine fois le ${shortDate(next)}.`, {
      action: { label: 'Annuler', run: () => void undoTask(id, task.name, before) },
    });
  } catch (e) {
    batch(() => { tasks.value = restore(tasks.value ?? doc, id, before); listMoveTick.value++; });
    showToast(`Pas enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  } finally {
    setSaving(id, false);
  }
}

async function undoTask(id: string, name: string, before: { lastDone: ISODate | null; due: ISODate }) {
  setSaving(id, true);
  try {
    const saved = await requireClient().updateJson(CONFIG.paths.tasks, parseTasksDoc, (cur) => restore(cur, id, before), `App : annulation pour ${id}`);
    batch(() => { tasks.value = saved; listMoveTick.value++; });
    storage.setJson(KEYS.tasks, saved);
    showToast(`${name} : annulé.`);
  } catch (e) {
    showToast(`Annulation impossible. ${explainError(e)}`, { error: true });
  } finally {
    setSaving(id, false);
  }
}

// ---------- repas (saisies groupées, envoyées après une courte pause) ----------

const pendingDays = new Set<ISODate>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export const MEALS_SAVE_DELAY_MS = 1200;

function updateMeal(date: ISODate, key: MealKey, change: (cur: ReturnType<typeof chooseBy>) => ReturnType<typeof chooseBy>) {
  const cur = meals.value.days[date]?.[key];
  meals.value = setMeal(meals.value, date, key, change(cur));
  storage.setJson(KEYS.meals, meals.value);
  pendingDays.add(date);
  mealsSaveState.value = '';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flushMeals(), MEALS_SAVE_DELAY_MS);
}

export const chooseMeal = (date: ISODate, key: MealKey, by: By) => updateMeal(date, key, (cur) => chooseBy(cur, by));
export const toggleMealFoodbag = (date: ISODate, key: MealKey) => updateMeal(date, key, (cur) => toggleFoodbag(cur));

export async function flushMeals(): Promise<void> {
  clearTimeout(saveTimer);
  const c = client.value;
  if (!pendingDays.size || !c) return;
  const dates = [...pendingDays].sort();
  pendingDays.clear();
  const local = meals.value;
  mealsSaveState.value = 'saving';
  try {
    await c.updateJson(CONFIG.paths.meals, parseMealsDoc, (remote) => mergeDays(remote, local, dates), `App : repas du ${dates.join(', ')}`);
    if (!pendingDays.size) mealsSaveState.value = 'saved';
  } catch (e) {
    dates.forEach((d) => pendingDays.add(d));
    mealsSaveState.value = '';
    showToast(`Repas non enregistrés. ${explainError(e)}`, { error: true, action: { label: 'Réessayer', run: () => void flushMeals() }, duration: 8000 });
  }
}

/** Repas modifiés non encore envoyés (tests et diagnostic). */
export const hasPendingMeals = () => pendingDays.size > 0;

// ---------- notifications ----------

export async function refreshNotif(): Promise<void> {
  try { notif.value = await notifState(subscriptions.value); } catch { notif.value = 'unsupported'; }
}

/** Appelée directement dans le gestionnaire du toucher : iOS exige le geste pour l'autorisation. */
export async function enableNotifications(): Promise<void> {
  try {
    const key = vapidKey.value;
    if (!key) throw new Error('Clé de notification absente : lance une fois le workflow « Rappels maison » sur GitHub.');
    const record = await subscribe(key);
    const saved = await requireClient().updateJson(CONFIG.paths.subscriptions, parseSubscriptions, (list) => [
      ...list.filter((s) => s.endpoint !== record.endpoint),
      { ...record, addedAt: today.value },
    ], `App : abonnement aux notifications (${record.device ?? 'appareil'})`);
    subscriptions.value = saved;
    showToast('Rappels activés sur cet appareil.');
  } catch (e) {
    showToast(`Activation impossible. ${explainError(e)}`, { error: true, duration: 8000 });
  }
  await refreshNotif();
}

export async function sendTestNotification(): Promise<void> {
  if (!subscriptions.value.length) {
    showToast("Aucun appareil enregistré : active d'abord les notifications.", { error: true, duration: 7000 });
    return;
  }
  try {
    await requireClient().dispatchWorkflow(CONFIG.reminderWorkflow, { test: 'true' });
    showToast('Test envoyé. La notification arrive en général en moins de 2 minutes.');
  } catch (e) {
    const msg = e instanceof GitHubError && (e.status === 403 || e.status === 404)
      ? "Le jeton n'a pas le droit Actions. Lance le test depuis GitHub : Actions → Rappels maison."
      : explainError(e);
    showToast(msg, { error: true, duration: 8000 });
  }
}

export const yesterday = () => shiftDays(today.value, -1);
