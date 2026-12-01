// Stockage local de l'appareil. Peut être indisponible (navigation privée) : jamais d'exception.
const PREFIX = 'maison.';

export const storage = {
  get(key: string): string | null {
    try { return localStorage.getItem(PREFIX + key); } catch { return null; }
  },
  set(key: string, value: string): void {
    try { localStorage.setItem(PREFIX + key, value); } catch { /* ignoré */ }
  },
  remove(key: string): void {
    try { localStorage.removeItem(PREFIX + key); } catch { /* ignoré */ }
  },
  getJson<T>(key: string, parse: (v: unknown) => T): T | null {
    const raw = this.get(key);
    if (!raw) return null;
    try { return parse(JSON.parse(raw)); } catch { return null; }
  },
  setJson(key: string, value: unknown): void {
    this.set(key, JSON.stringify(value));
  },
  /** Efface tout ce que l'app a stocké (déconnexion). */
  clear(): void {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    } catch { /* ignoré */ }
  },
};

export const KEYS = {
  token: 'token',
  tasks: 'cache.tasks',
  meals: 'cache.meals',
  pool: 'cache.pool',
  weather: 'cache.weather',
  vapid: 'vapid',
  /** Dernier onglet affiché, rouvert au lancement suivant. */
  tab: 'tab',
  /** Thème choisi dans les réglages (lu aussi par public/theme.js avant l'affichage). */
  theme: 'theme',
} as const;
