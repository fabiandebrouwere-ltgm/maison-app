// Pastille de l'icône de l'app : nombre de choses à faire aujourd'hui ou en retard.
// Calculée de la même façon par l'app (à l'ouverture, après « Fait ») et par le script des rappels (dans le push).
import type { PoolTask } from './pool.ts';
import { leadDaysOf, statusOf } from './tasks.ts';
import type { ISODate, TasksDoc } from './types.ts';

/**
 * Compte :
 * - les tâches de tasks.json en retard ou à faire aujourd'hui (Foodbag compris le jour de la commande) ;
 * - les tâches d'entretien de la piscine « au plus vite » ou à faire aujourd'hui.
 */
export function badgeCount(doc: TasksDoc | null | undefined, poolTasks: readonly PoolTask[], today: ISODate): number {
  const lead = leadDaysOf(doc);
  const tasks = (doc?.tasks ?? []).filter((t) => statusOf(t, today, lead).kind === 'late').length;
  const pool = poolTasks.filter((t) => t.level === 'urgent' || (t.level === 'soon' && t.inDays === 0)).length;
  return tasks + pool;
}
