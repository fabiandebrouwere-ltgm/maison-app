// Écrans de lancement iOS : une image par taille d'iPhone (en points) et par thème.
// iOS ignore le manifest pour l'écran de lancement : il faut des balises apple-touch-startup-image,
// avec une image à la résolution exacte de l'écran. Liste partagée par scripts/gen-splash.ts (génération
// des images) et vite.config.ts (balises du HTML).

export interface SplashDevice {
  /** Taille de l'écran en points, portrait. */
  w: number;
  h: number;
  /** Densité de pixels. */
  dpr: number;
  /** Hauteur de la barre d'état en points : la page commence en dessous (style « default »). */
  statusBar: number;
  models: string;
}

export const SPLASH_DEVICES: readonly SplashDevice[] = [
  { w: 440, h: 956, dpr: 3, statusBar: 62, models: '16 Pro Max, 17 Pro Max' },
  { w: 420, h: 912, dpr: 3, statusBar: 62, models: 'Air' },
  { w: 402, h: 874, dpr: 3, statusBar: 62, models: '16 Pro, 17, 17 Pro' },
  { w: 430, h: 932, dpr: 3, statusBar: 59, models: '14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus' },
  { w: 393, h: 852, dpr: 3, statusBar: 59, models: '14 Pro, 15, 15 Pro, 16' },
  { w: 428, h: 926, dpr: 3, statusBar: 47, models: '12 Pro Max, 13 Pro Max, 14 Plus' },
  { w: 390, h: 844, dpr: 3, statusBar: 47, models: '12, 13, 14, 16e' },
  { w: 375, h: 812, dpr: 3, statusBar: 44, models: 'X, XS, 11 Pro, 12 mini, 13 mini' },
  { w: 414, h: 896, dpr: 3, statusBar: 44, models: 'XS Max, 11 Pro Max' },
  { w: 414, h: 896, dpr: 2, statusBar: 48, models: 'XR, 11' },
  { w: 414, h: 736, dpr: 3, statusBar: 20, models: '8 Plus' },
  { w: 375, h: 667, dpr: 2, statusBar: 20, models: 'SE 2e et 3e gén., 8' },
];

export type SplashTheme = 'light' | 'dark';
/** Même fond que l'app (--bg de styles.css) : le passage de l'écran de lancement à l'app ne se voit pas. */
export const SPLASH_BG: Record<SplashTheme, string> = { light: '#f2f2f7', dark: '#000000' };
/** Taille de l'icône en points, identique à .boot-icon dans styles.css. */
export const SPLASH_ICON_PT = 120;

export const splashFile = (d: SplashDevice, theme: SplashTheme) => `splash/${d.w}x${d.h}@${d.dpr}x-${theme}.png`;

/**
 * Balises à placer dans le <head>. Le thème sombre d'abord, avec sa condition ; le clair ensuite, sans condition :
 * si iOS ne connaît pas prefers-color-scheme à cet endroit, il prend le clair.
 */
export function splashLinks(): string {
  return SPLASH_DEVICES.flatMap((d) => {
    const media = `screen and (device-width: ${d.w}px) and (device-height: ${d.h}px) and (-webkit-device-pixel-ratio: ${d.dpr}) and (orientation: portrait)`;
    return [
      `<link rel="apple-touch-startup-image" media="${media} and (prefers-color-scheme: dark)" href="./${splashFile(d, 'dark')}">`,
      `<link rel="apple-touch-startup-image" media="${media}" href="./${splashFile(d, 'light')}">`,
    ];
  }).join('\n  ');
}
