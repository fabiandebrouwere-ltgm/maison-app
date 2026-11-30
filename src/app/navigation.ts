// Changement d'onglet : barre d'onglets, balayage, dernier onglet rouvert au lancement.
import { TABS, type Tab } from '../core/links.ts';
import { tabDelta } from './gestures.ts';
import { KEYS, storage } from './services/storage.ts';
import { tab, tabDirection } from './state.ts';
import { reducedMotion } from './components/primitives.tsx';

/** Onglet demandé ; s'il est déjà affiché, on remonte en haut (comme dans les apps iOS). */
export function goToTab(next: Tab): void {
  const cur = tab.value;
  if (next === cur) {
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    return;
  }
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
