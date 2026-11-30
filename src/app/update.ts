// Nouvelle version de l'app : quand recharger sans couper Fabian au milieu d'une saisie.

export interface UpdateContext {
  /** App en arrière-plan. */
  hidden: boolean;
  /** Temps écoulé depuis le dernier retour au premier plan (ou le lancement). */
  msSinceVisible: number;
  /** Un toucher a eu lieu depuis ce retour. */
  interacted: boolean;
  /** Une feuille (dialog) est ouverte. */
  sheetOpen: boolean;
}

/** Délai pendant lequel un rechargement passe pour la fin du lancement. */
export const LAUNCH_GRACE_MS = 3000;

/**
 * `now` : recharger tout de suite (app cachée, ou tout juste rouverte et pas encore touchée).
 * `later` : attendre le prochain retour au premier plan, et proposer « Recharger ».
 */
export function reloadDecision(c: UpdateContext): 'now' | 'later' {
  if (c.hidden) return 'now';
  if (!c.interacted && !c.sheetOpen && c.msSinceVisible < LAUNCH_GRACE_MS) return 'now';
  return 'later';
}
