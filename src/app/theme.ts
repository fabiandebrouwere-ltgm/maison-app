// Thème choisi dans les réglages. L'application au document est faite par public/theme.js
// (avant le premier affichage, puis à chaque changement de choix ou du réglage de l'iPhone).
import { signal } from '@preact/signals';
import { KEYS, storage } from './services/storage.ts';

export type ThemePref = 'auto' | 'light' | 'dark' | 'cyber';

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemePref; label: string }> = [
  { value: 'auto', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'cyber', label: 'Cyberpunk' },
];

/** Valeur stockée → choix ; tout ce qui n'est pas reconnu vaut « Automatique ». */
export function parseThemePref(v: string | null): ThemePref {
  return v === 'light' || v === 'dark' || v === 'cyber' ? v : 'auto';
}

export const themePref = signal<ThemePref>(parseThemePref(storage.get(KEYS.theme)));

declare global {
  interface Window { maisonTheme?: { apply: () => string } }
}

export function setThemePref(p: ThemePref): void {
  if (p === 'auto') storage.remove(KEYS.theme); else storage.set(KEYS.theme, p);
  themePref.value = p;
  window.maisonTheme?.apply();
}
