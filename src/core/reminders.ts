// Décide quelles notifications envoyer. Fonctions pures : aucune E/S, testables à la date près.
import { daysBetween, numericDate, plural, shiftDays, weeklyDue } from './dates.ts';
import { linkHash } from './links.ts';
import { LEVEL_RANK, type Level, type PoolTask } from './pool.ts';
import { DEFAULT_LEAD_DAYS, DEFAULT_REPEAT_DAYS, isPoolTask, isWeekly } from './tasks.ts';
import type { ISODate, NotifyState, PushMessage, TasksDoc } from './types.ts';

export interface Now {
  date: ISODate;
  hour: number;
}

interface Plan {
  notifications: PushMessage[];
  state: NotifyState;
}

/** Tâches mensuelles : J-lead, jour J, puis tous les `repeat` jours tant que ce n'est pas fait. */
export function planMonthly(doc: TasksDoc, state: NotifyState, today: ISODate, appUrl: string): Plan {
  const lead = doc.reminders?.leadDays ?? DEFAULT_LEAD_DAYS;
  const repeat = doc.reminders?.repeatOverdueDays ?? DEFAULT_REPEAT_DAYS;
  const notifications: PushMessage[] = [];
  const keep: NotifyState = {};

  for (const t of doc.tasks) {
    if (isWeekly(t)) continue;
    // La clé inclut l'échéance : cocher la tâche (nouvelle échéance) remet les rappels à zéro.
    const key = `${t.id}|${t.due}`;
    const st = { ...(state[key] ?? {}) };
    const d = daysBetween(today, t.due);
    let body: string | null = null;

    if (d > 0 && d <= lead && !st.lead) {
      body = `À faire dans ${plural(d, 'jour')} (${numericDate(t.due)})`;
      st.lead = today;
    } else if (d <= 0 && !st.due) {
      body = d === 0 ? "À faire aujourd'hui" : `En retard de ${plural(-d, 'jour')}`;
      st.due = today;
      st.last = today;
    } else if (d < 0 && st.last && daysBetween(st.last, today) >= repeat) {
      body = `En retard de ${plural(-d, 'jour')}`;
      st.last = today;
    }

    if (body) notifications.push({ title: t.name, body, tag: t.id, url: appUrl + linkHash({ tab: isPoolTask(t) ? 'piscine' : 'maison', open: { kind: 'tache', id: t.id } }) });
    if (Object.keys(st).length) keep[key] = st;
  }
  return { notifications, state: keep };
}

/** Fenêtre d'envoi d'un créneau hebdo : les tâches planifiées GitHub peuvent avoir du retard. */
export const WEEKLY_WINDOW_HOURS = 3;

/** Tâches hebdomadaires : un rappel par créneau de `remindAt`, une seule fois. */
export function planWeekly(doc: TasksDoc, state: NotifyState, now: Now, appUrl: string): Plan {
  const notifications: PushMessage[] = [];
  const keep: NotifyState = {};
  const weeklyIds = new Set(doc.tasks.filter(isWeekly).map((t) => t.id));

  for (const t of doc.tasks) {
    if (!isWeekly(t)) continue;
    const due = weeklyDue(t.due, now.date);
    for (const slot of t.remindAt) {
      const slotDate = shiftDays(due, slot.weekday - t.dueWeekday);
      const key = `${t.id}|${due}|${slot.weekday}`;
      if (state[key]) { keep[key] = state[key]; continue; }
      const inWindow = now.date === slotDate && now.hour >= slot.hour && now.hour <= slot.hour + WEEKLY_WINDOW_HOURS;
      if (!inWindow) continue;
      const body = slotDate === due ? 'Dernier rappel : à faire avant ce soir.' : `À faire avant ${t.dueLabel ?? numericDate(due)}.`;
      notifications.push({ title: t.name, body, tag: t.id, url: `${appUrl}#repas` });
      keep[key] = { sent: now.date };
    }
  }
  // Créneaux de la semaine écoulée : gardés 7 jours puis oubliés.
  for (const [k, v] of Object.entries(state)) {
    const [id, due] = k.split('|');
    if (!(k in keep) && id && due && weeklyIds.has(id) && due >= shiftDays(now.date, -7)) keep[k] = v;
  }
  return { notifications, state: keep };
}

/** Les rappels mensuels partent le matin ; les créneaux du soir ne servent qu'aux tâches hebdo. */
export const MORNING_LIMIT_HOUR = 12;

export function planAll(doc: TasksDoc, state: NotifyState, now: Now, appUrl: string): Plan {
  const weeklyIds = new Set(doc.tasks.filter(isWeekly).map((t) => t.id));
  const isWeeklyKey = (k: string) => weeklyIds.has(k.split('|')[0] ?? '');
  const monthly = now.hour < MORNING_LIMIT_HOUR
    ? planMonthly(doc, state, now.date, appUrl)
    : { notifications: [], state: Object.fromEntries(Object.entries(state).filter(([k]) => !isWeeklyKey(k))) };
  const weekly = planWeekly(doc, state, now, appUrl);
  return {
    notifications: [...monthly.notifications, ...weekly.notifications],
    state: { ...monthly.state, ...weekly.state },
  };
}

/**
 * Piscine : une notification quand une tâche passe à « bientôt » ou « au plus vite »,
 * puis à nouveau seulement si elle s'aggrave ou change d'action. Une tâche revenue à
 * « possible » ou « rien à faire » est oubliée (elle pourra notifier de nouveau plus tard).
 */
export function planPool(tasks: PoolTask[], state: NotifyState, today: ISODate, appUrl: string): Plan {
  const notifications: PushMessage[] = [];
  const keep: NotifyState = {};
  for (const t of tasks) {
    if (t.level !== 'soon' && t.level !== 'urgent') continue;
    const key = `pool|${t.id}`;
    const prev = state[key];
    const worse = !prev || LEVEL_RANK[t.level] > LEVEL_RANK[(prev.level as Level) ?? 'ok'] || prev.name !== t.name;
    if (worse) {
      const when = t.level === 'urgent' ? 'Au plus vite' : t.inDays === 0 ? "Aujourd'hui" : t.inDays === 1 ? "D'ici demain" : `D'ici ${t.inDays} jours`;
      notifications.push({ title: t.name, body: `${when} : ${t.reason}`, tag: `pool-${t.id}`, url: appUrl + linkHash({ tab: 'piscine', open: { kind: 'entretien', id: t.id } }) });
      keep[key] = { level: t.level, name: t.name, sent: today };
    } else {
      keep[key] = prev;
    }
  }
  return { notifications, state: keep };
}
