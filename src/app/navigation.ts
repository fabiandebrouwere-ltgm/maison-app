// Changement d'onglet : barre d'onglets, balayage, dernier onglet rouvert au lancement.
import { TABS, type Tab } from '../core/links.ts';
import { tabDelta } from './gestures.ts';
import { KEYS, storage } from './services/storage.ts';
import { tab, tabDirection } from './state.ts';
import { reducedMotion } from './components/primitives.tsx';

/** Position de défilement de chaque onglet, gardée tant que l'app reste ouverte (comme une barre d'onglets iOS). */
const positions = new Map<Tab, number>();

/** À appeler avant tout changement d'onglet ; `top` : l'onglet visé s'ouvrira en haut (lien, raccourci). */
export function leaveTab(next: Tab, top = false): void {
  if (tab.peek() !== next) positions.set(tab.peek(), window.scrollY);
  if (top) positions.delete(next);
}

export const savedPosition = (t: Tab): number => positions.get(t) ?? 0;

/** Onglet demandé ; s'il est déjà affiché, on remonte en haut (comme dans les apps iOS). */
export function goToTab(next: Tab): void {
  const cur = tab.value;
  if (next === cur) {
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    return;
  }
  leaveTab(next);
  tabDirection.value = tabDelta(cur, next);
  history.replaceState(null, '', `#${next}`);
  tab.value = next;
}

export const rememberTab = (t: Tab) => storage.set(KEYS.tab, t);

/** Dernier onglet affiché, ou Maison. */
export function lastTab(): Tab {
  const t = storage.get(KEYS.tab);
  return t && (TABS as readonly string[]).includes(t) ? (t as Tab) : 'maison';
}
