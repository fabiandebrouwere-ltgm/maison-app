// Gestes tactiles : décisions pures (testées dans tests/unit/gestures.test.ts), sans DOM.
import { TABS, type Tab } from '../core/links.ts';

/** En dessous de ce déplacement (px), le geste n'a pas encore de direction. */
export const SLOP_PX = 10;

/** Direction dominante du geste, une fois sorti de la zone morte. */
export function lockAxis(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.hypot(dx, dy) < SLOP_PX) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
}

/**
 * Balayage horizontal sur le contenu : onglet suivant (1), précédent (-1) ou rien (0).
 * Il faut un geste franc : au moins 60 px, deux fois plus horizontal que vertical, en moins de 0,7 s.
 */
export function tabSwipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy) || ms > 700) return 0;
  return dx < 0 ? 1 : -1;
}

/** Onglet voisin dans l'ordre de la barre ; null au bout (pas de boucle, comme iOS). */
export function neighbourTab(current: Tab, dir: -1 | 1): Tab | null {
  return TABS[TABS.indexOf(current) + dir] ?? null;
}

/** Sens du glissé entre deux onglets : vers la droite de la barre = 1. */
export function tabDelta(from: Tab, to: Tab): -1 | 0 | 1 {
  return Math.sign(TABS.indexOf(to) - TABS.indexOf(from)) as -1 | 0 | 1;
}

/**
 * Balayage d'une ligne vers la gauche pour « Fait » : validé au-delà de 40 % de la largeur,
 * ou d'un coup sec (au moins 50 px à plus de 0,5 px/ms).
 */
export function rowSwipeCommits(dx: number, width: number, ms: number): boolean {
  const dist = -dx;
  if (dist <= 0) return false;
  return dist >= width * 0.4 || (dist >= 50 && dist / Math.max(ms, 1) > 0.5);
}

/** Position affichée de la ligne : suit le doigt vers la gauche, résiste au-delà de 70 %, jamais vers la droite. */
export function rowOffset(dx: number, width: number): number {
  if (dx >= 0) return 0;
  const max = width * 0.7;
  return -dx <= max ? dx : -(max + (-dx - max) * 0.25);
}

/**
 * Contenu d'une feuille déjà en haut : glisser vers le bas la ferme ('drag'), tout autre sens est laissé
 * au défilement ('no'). 'wait' : un doigt qui tremble en touchant un bouton n'est pas un glissé.
 */
export function sheetDragIntent(dx: number, dy: number): 'wait' | 'drag' | 'no' {
  if (Math.hypot(dx, dy) < 6) return 'wait';
  return dy > 0 && dy > Math.abs(dx) ? 'drag' : 'no';
}
