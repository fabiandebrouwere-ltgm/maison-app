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

/**
 * Aucune notification la nuit : GitHub retarde les passages, parfois jusqu'à 3 h du matin.
 * Ce qui est dû part au premier passage entre 8 h et 22 h (heure de Bruxelles).
 */
export const FIRST_SEND_HOUR = 8;
export const LAST_SEND_HOUR = 22;
export const canSendAt = (hour: number): boolean => hour >= FIRST_SEND_HOUR && hour < LAST_SEND_HOUR;

/**
 * Tâches hebdomadaires : un rappel par créneau de `remindAt`, une seule fois. Un créneau manqué est rattrapé
 * au passage suivant, jusqu'au créneau d'après ou à la fin du jour de l'échéance.
 */
export function planWeekly(doc: TasksDoc, state: NotifyState, now: Now, appUrl: string): Plan {
  const notifications: PushMessage[] = [];
  const keep: NotifyState = {};
  const weeklyIds = new Set(doc.tasks.filter(isWeekly).map((t) => t.id));

  for (const t of doc.tasks) {
    if (!isWeekly(t)) continue;
    const due = weeklyDue(t.due, now.date);
    const slots = t.remindAt
      // Le créneau précède toujours l'échéance (samedi pour un mardi : 3 jours avant).
      .map((slot) => ({ ...slot, date: shiftDays(due, -((t.dueWeekday - slot.weekday + 7) % 7)) }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
    const started = slots.filter((s) => s.date < now.date || (s.date === now.date && s.hour <= now.hour));
    const latest = started.at(-1);
    for (const slot of slots) {
      const key = `${t.id}|${due}|${slot.weekday}`;
      if (state[key]) { keep[key] = state[key]; continue; }
      if (slot !== latest) continue;
      const body = slot.date === due ? 'Dernier rappel : à faire avant ce soir.' : now.date === due ? 'À faire avant ce soir.' : `À faire avant ${t.dueLabel ?? numericDate(due)}.`;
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

export function planAll(doc: TasksDoc, state: NotifyState, now: Now, appUrl: string): Plan {
  // La nuit : rien n'est envoyé ni oublié, le passage suivant s'en charge.
  if (!canSendAt(now.hour)) return { notifications: [], state };
  const monthly = planMonthly(doc, state, now.date, appUrl);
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
