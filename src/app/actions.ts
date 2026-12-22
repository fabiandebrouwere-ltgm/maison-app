// Actions de l'app : lecture/écriture des données, avec mise à jour optimiste et annulation.
import { batch } from '@preact/signals';
import { CONFIG } from '../core/config.ts';
import { shiftDays, shortDate } from '../core/dates.ts';
import { chooseBy, emptyMeals, mergeDays, setMeal, toggleFoodbag } from '../core/meals.ts';
import { addReading, markPoolTaskDone, type PoolTask } from '../core/pool.ts';
import { addLogEntry, formatMinutes, labelForTask, newLogId, removeLogEntry } from '../core/poolTime.ts';
import { isPoolTask, isWeekly, markDone, restore } from '../core/tasks.ts';
import type { By, ISODate, MealKey, PoolDoc, PoolLogEntry } from '../core/types.ts';
import { parseMealsDoc, parsePoolDoc, parseSubscriptions, parseTasksDoc, parseVapidPublic, parseWeatherDoc } from '../core/validate.ts';
import { explainError, GitHubClient, GitHubError } from './services/github.ts';
import { notifState, subscribe } from './services/push.ts';
import { KEYS, storage } from './services/storage.ts';
import {
  client, listMoveTick, loadStatus, meals, mealsSaveState, notif, pool, refreshToday, saving, showToast,
  subscriptions, tasks, today, token, vapidKey, weather,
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
    pool.value = null;
    weather.value = null;
    subscriptions.value = [];
    vapidKey.value = null;
  });
}

// ---------- chargement ----------

/**
 * Écritures en cours et passées, par fichier : une lecture commencée avant une écriture rapporte une version périmée,
 * qui ne doit pas remplacer à l'écran ce qui vient d'être enregistré.
 */
const activity = { tasks: { seq: 0, active: 0 }, pool: { seq: 0, active: 0 } };

async function writing<T>(kind: keyof typeof activity, write: () => Promise<T>): Promise<T> {
  const a = activity[kind];
  a.seq++;
  a.active++;
  try { return await write(); } finally { a.active--; a.seq++; }
}

/** Données relues identiques : on garde l'objet affiché, donc aucun rendu inutile à chaque retour dans l'app. */
const keepIfSame = <T>(shown: T, read: T): T => (JSON.stringify(shown) === JSON.stringify(read) ? shown : read);

let loadRun = 0;
let lastApplied = 0;

export async function load(): Promise<void> {
  const c = client.value;
  if (!c) return;
  refreshToday();
  const run = ++loadRun;
  try {
    await flushMeals();
    const before = { tasks: activity.tasks.seq, pool: activity.pool.seq, meals: mealEditSeq };
    const fresh = (kind: keyof typeof activity) => activity[kind].active === 0 && activity[kind].seq === before[kind];
    const [t, m, s, v, p, w] = await Promise.all([
      c.readJson(CONFIG.paths.tasks, parseTasksDoc),
      c.readJson(CONFIG.paths.meals, parseMealsDoc),
      c.readJson(CONFIG.paths.subscriptions, parseSubscriptions),
      c.readJson(CONFIG.paths.vapid, parseVapidPublic),
      c.readJson(CONFIG.paths.pool, parsePoolDoc),
      c.readJson(CONFIG.paths.weather, parseWeatherDoc),
    ]);
    // Déconnexion pendant la lecture, ou lecture plus récente déjà affichée : résultat ignoré.
    if (client.value !== c || run < lastApplied) return;
    lastApplied = run;
    const editedDays = [...mealEdits].filter(([, seq]) => seq > before.meals).map(([d]) => d);
    batch(() => {
      if (fresh('tasks')) tasks.value = keepIfSame(tasks.value, t.data);
      meals.value = keepIfSame(meals.value, mergeDays(m.data, meals.value, new Set([...pendingDays, ...editedDays])));
      subscriptions.value = keepIfSame(subscriptions.value, s.data);
      if (v.data) vapidKey.value = v.data;
      if (fresh('pool')) pool.value = keepIfSame(pool.value, p.data);
      weather.value = keepIfSame(weather.value, w.data);
      loadStatus.value = { text: '', error: false, at: new Date() };
    });
    storage.setJson(KEYS.pool, pool.value);
    storage.setJson(KEYS.weather, w.data);
    storage.setJson(KEYS.tasks, tasks.value);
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

export async function markTaskDone(id: string, date: ISODate, minutes?: number): Promise<void> {
  const doc = tasks.value;
  const task = doc?.tasks.find((t) => t.id === id);
  if (!doc || !task || saving.value.has(id)) return;
  if (date > today.value) { showToast('La date ne peut pas être dans le futur.', { error: true }); return; }
  const before = { lastDone: task.lastDone, due: task.due };

  // Mise à jour immédiate à l'écran, puis enregistrement.
  const optimistic = markDone(doc, id, date);
  batch(() => { tasks.value = optimistic; setSaving(id, true); listMoveTick.value++; });
  try {
    const saved = await writing('tasks', () => requireClient().updateJson(CONFIG.paths.tasks, parseTasksDoc, (cur) => markDone(cur, id, date), `App : ${id} fait le ${date}`));
    tasks.value = saved;
    storage.setJson(KEYS.tasks, saved);
    const next = saved.tasks.find((t) => t.id === id)?.due ?? '';
    // Temps passé sur une tâche de la piscine : noté dans le journal de pool.json.
    let logId: string | null = null;
    if (minutes && isPoolTask(task) && pool.value) {
      logId = newLogId();
      const entry: PoolLogEntry = { id: logId, date, label: labelForTask(task.id, task.name), minutes, taskId: task.id };
      await savePool((p) => addLogEntry(p, entry), `App : piscine, ${formatMinutes(minutes)} pour ${entry.label}`).catch(() => { logId = null; });
    }
    showToast(isWeekly(task) ? `${task.name} : fait. Prochaine commande avant le ${shortDate(next)}.` : `${task.name} : fait. Prochaine fois le ${shortDate(next)}.`, {
      action: { label: 'Annuler', run: () => void undoTask(id, task.name, before, logId) },
    });
  } catch (e) {
    batch(() => { tasks.value = restore(tasks.value ?? doc, id, before); listMoveTick.value++; });
    showToast(`Pas enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  } finally {
    setSaving(id, false);
  }
}

async function undoTask(id: string, name: string, before: { lastDone: ISODate | null; due: ISODate }, logId: string | null = null) {
  setSaving(id, true);
  try {
    const saved = await writing('tasks', () => requireClient().updateJson(CONFIG.paths.tasks, parseTasksDoc, (cur) => restore(cur, id, before), `App : annulation pour ${id}`));
    if (logId) await savePool((p) => removeLogEntry(p, logId), `App : piscine, annulation du temps pour ${id}`);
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
/** Numéro d'ordre de la dernière saisie de chaque jour (voir load). */
const mealEdits = new Map<ISODate, number>();
let mealEditSeq = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export const MEALS_SAVE_DELAY_MS = 1200;

function updateMeal(date: ISODate, key: MealKey, change: (cur: ReturnType<typeof chooseBy>) => ReturnType<typeof chooseBy>) {
  const cur = meals.value.days[date]?.[key];
  meals.value = setMeal(meals.value, date, key, change(cur));
  storage.setJson(KEYS.meals, meals.value);
  pendingDays.add(date);
  mealEdits.set(date, ++mealEditSeq);
  mealsSaveState.value = '';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flushMeals(), MEALS_SAVE_DELAY_MS);
}

export const chooseMeal = (date: ISODate, key: MealKey, by: By) => updateMeal(date, key, (cur) => chooseBy(cur, by));
export const toggleMealFoodbag = (date: ISODate, key: MealKey) => updateMeal(date, key, (cur) => toggleFoodbag(cur));

/** Un seul envoi à la fois : deux envois croisés pourraient remettre une ancienne saisie par-dessus la nouvelle. */
let flushing: Promise<void> | null = null;

export function flushMeals(): Promise<void> {
  clearTimeout(saveTimer);
  if (flushing) return flushing.then(flushMeals);
  flushing = sendMeals().finally(() => { flushing = null; });
  return flushing;
}

async function sendMeals(): Promise<void> {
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

// ---------- piscine ----------

const requirePool = (p: PoolDoc | null): PoolDoc => {
  if (!p) throw new Error('data/pool.json absent du repo privé.');
  return p;
};

async function savePool(change: (p: PoolDoc) => PoolDoc, message: string): Promise<PoolDoc> {
  const saved = await writing('pool', () => requireClient().updateJson(CONFIG.paths.pool, parsePoolDoc, (cur) => change(requirePool(cur)), message));
  const doc = requirePool(saved);
  pool.value = doc;
  storage.setJson(KEYS.pool, doc);
  return doc;
}

export async function recordReading(date: ISODate, waterC: number): Promise<void> {
  const before = pool.value;
  if (!before) return;
  if (!(waterC >= -5 && waterC <= 45)) { showToast('Température invalide : entre -5 et 45 °C.', { error: true }); return; }
  pool.value = addReading(before, { date, waterC });
  try {
    await savePool((p) => addReading(p, { date, waterC }), `App : relevé piscine ${waterC} °C le ${date}`);
    showToast(`Relevé enregistré : ${String(waterC).replace('.', ',')} °C. L'estimation est recalée.`);
  } catch (e) {
    pool.value = before;
    showToast(`Relevé non enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  }
}

export async function completePoolTask(task: PoolTask, date: ISODate, minutes?: number): Promise<void> {
  const before = pool.value;
  if (!before || saving.value.has(`pool-${task.id}`)) return;
  const key = `pool-${task.id}`;
  const logId = minutes ? newLogId() : null;
  const apply = (p: PoolDoc) => {
    const done = markPoolTaskDone(p, task, date);
    return logId && minutes ? addLogEntry(done, { id: logId, date, label: labelForTask(task.id, task.name), minutes, taskId: task.id }) : done;
  };
  pool.value = apply(before);
  setSaving(key, true);
  try {
    await savePool(apply, `App : piscine, ${task.id} fait le ${date}${minutes ? ` (${formatMinutes(minutes)})` : ''}`);
    // Annuler : on remet la date précédente (ou rien) et l'équipement d'avant.
    const restore = (p: PoolDoc): PoolDoc => {
      const done = { ...p.done };
      const prev = before.done[task.id];
      if (prev) done[task.id] = prev; else delete done[task.id];
      const restored = { ...p, done, equipment: before.equipment };
      return logId ? removeLogEntry(restored, logId) : restored;
    };
    showToast(minutes ? `${task.name} : fait (${formatMinutes(minutes)}).` : `${task.name} : fait.`, {
      action: {
        label: 'Annuler',
        run: () => void savePool(restore, `App : annulation piscine ${task.id}`)
          .then(() => showToast(`${task.name} : annulé.`))
          .catch((e) => showToast(`Annulation impossible. ${explainError(e)}`, { error: true })),
      },
    });
  } catch (e) {
    pool.value = before;
    showToast(`Pas enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  } finally {
    setSaving(key, false);
  }
}

export async function setEquipment(next: PoolDoc['equipment']): Promise<void> {
  const before = pool.value;
  if (!before) return;
  pool.value = { ...before, equipment: next };
  try {
    await savePool((p) => ({ ...p, equipment: next }), `App : équipement piscine (pompe ${next.pump}, UV ${next.uv})`);
    showToast('Équipement mis à jour.');
  } catch (e) {
    pool.value = before;
    showToast(`Pas enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  }
}

/** Relance le workflow de rappels, qui récupère la météo (environ 1 minute). */
export async function refreshWeather(): Promise<void> {
  try {
    await requireClient().dispatchWorkflow(CONFIG.reminderWorkflow, {});
    showToast('Mise à jour de la météo lancée : environ 1 minute. Tire la page vers le bas ensuite.', { duration: 7000 });
  } catch (e) {
    const msg = e instanceof GitHubError && (e.status === 403 || e.status === 404)
      ? "Le jeton n'a pas le droit Actions : lance « Rappels maison » depuis GitHub."
      : explainError(e);
    showToast(msg, { error: true, duration: 8000 });
  }
}


/** Opération libre (hors programme) : taille des plantes, vidange… */
export async function addPoolOperation(label: string, date: ISODate, minutes: number): Promise<void> {
  const before = pool.value;
  const clean = label.trim().slice(0, 80);
  if (!before || !clean || !(minutes >= 1 && minutes <= 1440)) return;
  const entry: PoolLogEntry = { id: newLogId(), date, label: clean, minutes };
  pool.value = addLogEntry(before, entry);
  try {
    await savePool((p) => addLogEntry(p, entry), `App : piscine, ${formatMinutes(minutes)} pour ${clean}`);
    showToast(`${clean} : ${formatMinutes(minutes)} noté.`, {
      action: { label: 'Annuler', run: () => void removePoolLogEntry(entry.id, false) },
    });
  } catch (e) {
    pool.value = before;
    showToast(`Pas enregistré. ${explainError(e)}`, { error: true, duration: 7000 });
  }
}

export async function removePoolLogEntry(id: string, withUndo = true): Promise<void> {
  const before = pool.value;
  const entry = before?.log.find((e) => e.id === id);
  if (!before || !entry) return;
  pool.value = removeLogEntry(before, id);
  try {
    await savePool((p) => removeLogEntry(p, id), `App : piscine, suppression d'une opération (${entry.label})`);
    showToast(`${entry.label} (${formatMinutes(entry.minutes)}) supprimé.`, withUndo
      ? { action: { label: 'Annuler', run: () => void savePool((p) => addLogEntry(p, entry), `App : piscine, rétablissement (${entry.label})`).then(() => showToast('Rétabli.'))
        .catch((e) => showToast(`Rétablissement impossible. ${explainError(e)}`, { error: true })) } }
      : {});
  } catch (e) {
    pool.value = before;
    showToast(`Pas supprimé. ${explainError(e)}`, { error: true, duration: 7000 });
  }
}
