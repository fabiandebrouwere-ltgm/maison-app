// Icônes SVG (glyphes pleins, même graisse optique, grille 24).
import type { JSX } from 'preact';

type P = JSX.SVGAttributes<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', 'aria-hidden': true } as const;

export const Gear = (p: P) => (
  <svg {...base} width={24} height={24} {...p}>
    <g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
      <path d="M19.18 10.22 L21.49 10.57 L21.49 13.43 L19.18 13.78 L18.34 15.82 L19.72 17.70 L17.70 19.72 L15.82 18.34 L13.78 19.18 L13.43 21.49 L10.57 21.49 L10.22 19.18 L8.18 18.34 L6.30 19.72 L4.28 17.70 L5.66 15.82 L4.82 13.78 L2.51 13.43 L2.51 10.57 L4.82 10.22 L5.66 8.18 L4.28 6.30 L6.30 4.28 L8.18 5.66 L10.22 4.82 L10.57 2.51 L13.43 2.51 L13.78 4.82 L15.82 5.66 L17.70 4.28 L19.72 6.30 L18.34 8.18 Z" />
      <circle cx="12" cy="12" r="3.1" />
    </g>
  </svg>
);

export const TabHouse = (p: P) => (<svg {...base} width={26} height={26} {...p}><path fill="currentColor" d="M11.3 3.3a1 1 0 0 1 1.4 0l7.6 7.2c.4.4.7.9.7 1.5v7.5c0 1-.8 1.8-1.8 1.8h-4v-5.1a1.2 1.2 0 0 0-1.2-1.2h-4a1.2 1.2 0 0 0-1.2 1.2v5.1h-4c-1 0-1.8-.8-1.8-1.8V12c0-.6.3-1.1.7-1.5l7.6-7.2Z" /></svg>);
export const TabMeals = (p: P) => (<svg {...base} width={26} height={26} {...p}><path fill="currentColor" d="M6.2 2.5c.4 0 .8.3.8.8v5h1V3.3a.8.8 0 0 1 1.5 0v5h1V3.3a.8.8 0 0 1 1.5 0V9a3.3 3.3 0 0 1-2.8 3.3v8.3a1.2 1.2 0 0 1-2.4 0v-8.3A3.3 3.3 0 0 1 4 9V3.3c0-.5.3-.8.8-.8h1.4Zm11.6 0c.7 0 1.2.5 1.2 1.2v16.9a1.2 1.2 0 0 1-2.4 0V15h-1.5c-.6 0-1-.5-1-1V8.2c0-3.2 1.6-5.7 3.7-5.7Z" /></svg>);
export const TabStats = (p: P) => (<svg {...base} width={26} height={26} {...p}><path fill="currentColor" d="M4.5 13h2.8c.7 0 1.2.5 1.2 1.2v5.6c0 .7-.5 1.2-1.2 1.2H4.5c-.7 0-1.2-.5-1.2-1.2v-5.6c0-.7.5-1.2 1.2-1.2Zm6.1-5h2.8c.7 0 1.2.5 1.2 1.2v10.6c0 .7-.5 1.2-1.2 1.2h-2.8c-.7 0-1.2-.5-1.2-1.2V9.2c0-.7.5-1.2 1.2-1.2Zm6.1-5h2.8c.7 0 1.2.5 1.2 1.2v15.6c0 .7-.5 1.2-1.2 1.2h-2.8c-.7 0-1.2-.5-1.2-1.2V4.2c0-.7.5-1.2 1.2-1.2Z" /></svg>);

export const ChevronLeft = () => (<svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M8 2 2 8l6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>);
export const ChevronRight = () => (<svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="m2 2 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>);
export const Disclosure = () => (<svg class="chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="m1 1 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>);
export const Check = (p: P) => (<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" {...p}><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>);

/** Glyphes de catégorie (blancs, posés sur une tuile teintée). */
const DropGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6c.35 0 .68.16.9.44 2.9 3.62 5.85 7.7 5.85 11.21a6.75 6.75 0 0 1-13.5 0c0-3.5 2.95-7.59 5.85-11.21.22-.28.55-.44.9-.44Z" /><path fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round" d="M9.2 14.6a3 3 0 0 0 2.4 2.7" /></svg>);
const WavesGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M3 8c1.5 0 1.5-1.5 3-1.5S7.5 8 9 8s1.5-1.5 3-1.5S13.5 8 15 8s1.5-1.5 3-1.5S19.5 8 21 8M3 12.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5M3 17c1.5 0 1.5-1.5 3-1.5S7.5 17 9 17s1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5S19.5 17 21 17" /></svg>);
const ShoeGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.2 6.6h2.2c.5 0 .9.3 1.1.8l.6 1.6 1.7-.9a1 1 0 0 1 1.3.4l.4.7 1.5-.8a1 1 0 0 1 1.3.4l.9 1.7 3.2 1c1.7.5 2.8 2 2.8 3.8v.6H2.7V8.1c0-.8.7-1.5 1.5-1.5Z" /><rect x="2.7" y="17.1" width="18.6" height="2.4" rx="1.2" fill="currentColor" /></svg>);
const KeyGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8.5 3.5a5.25 5.25 0 0 1 4.95 7l7.2 7.2c.22.22.35.53.35.85v1.7c0 .41-.34.75-.75.75h-2.5a.75.75 0 0 1-.75-.75v-1.25H15.5a.75.75 0 0 1-.75-.75V17h-1.5l-2.73-2.73A5.25 5.25 0 1 1 8.5 3.5Zm-1 3.25a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" /></svg>);
const CheckGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m5.5 12.5 4.2 4.2 8.8-9.4" /></svg>);
const BagGlyph = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8.2 7V6.3a3.8 3.8 0 0 1 7.6 0V7h2.1c.8 0 1.4.6 1.5 1.4l.9 11.1c.1.9-.6 1.6-1.5 1.6H5.2c-.9 0-1.6-.7-1.5-1.6l.9-11.1C4.7 7.6 5.3 7 6.1 7h2.1Zm1.8 0h4V6.3a2 2 0 1 0-4 0V7Zm-.9 3.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Zm5.8 0a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z" /></svg>);

export const GLYPHS = { drop: DropGlyph, waves: WavesGlyph, shoe: ShoeGlyph, key: KeyGlyph, check: CheckGlyph, bag: BagGlyph } as const;
export type GlyphName = keyof typeof GLYPHS;

export const TabPool = (p: P) => (
  <svg {...base} width={26} height={26} {...p}>
    <path fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M3 8.5c1.5 0 1.5-1.4 3-1.4s1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4M3 13c1.5 0 1.5-1.4 3-1.4S7.5 13 9 13s1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4S19.5 13 21 13M3 17.5c1.5 0 1.5-1.4 3-1.4s1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4 1.5-1.4 3-1.4 1.5 1.4 3 1.4" />
  </svg>
);

/** Pictogrammes d'alerte météo. */
export const Frost = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5" /></g></svg>
);
export const Sun = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" /><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></g></svg>
);
export const Wind = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M3 9h11.5a2.75 2.75 0 1 0-2.75-2.75M3 13.5h15.5a2.75 2.75 0 1 1-2.75 2.75M3 18h7" /></svg>
);
