// Gestes : balayer une ligne vers la gauche pour « Fait », balayer le contenu pour changer d'onglet.
// Événements pointeur : le défilement vertical reste au navigateur (touch-action: pan-y dans styles.css).
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, type MutableRef } from 'preact/hooks';
import { lockAxis, neighbourTab, rowOffset, rowSwipeCommits, tabSwipeDirection } from '../gestures.ts';
import { goToTab } from '../navigation.ts';
import { tab } from '../state.ts';
import { Check } from './Icons.tsx';
import { reducedMotion } from './primitives.tsx';

/** Gestes déjà pris en charge par une ligne : le balayage d'onglet les ignore. */
const consumed = new WeakSet<Event>();

/** Après un glissé, le « clic » qui suit le relâchement est annulé (il ouvrirait la feuille). */
function swallowNextClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 400);
}

type LiProps = Omit<JSX.HTMLAttributes<HTMLLIElement>, 'children'> & Record<`data-${string}`, string>;

interface SwipeRowProps extends LiProps {
  /** Action lancée quand le balayage est validé ; absente ou disabled : ligne normale. */
  onSwipe?: () => void;
  disabled?: boolean;
  actionLabel?: string;
  children: ComponentChildren;
}

/** Ligne de liste qu'on balaie vers la gauche pour la marquer faite (avec l'« Annuler » habituel). */
export function SwipeRow({ onSwipe, disabled, actionLabel = 'Fait', children, class: cls, ...li }: SwipeRowProps) {
  const content = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLSpanElement>(null);
  const active = !!onSwipe && !disabled;
  // Toujours la dernière action, sans réabonner les écouteurs (un rendu en plein geste le casserait).
  const run = useRef(onSwipe);
  run.current = onSwipe;

  useEffect(() => {
    const el = content.current;
    if (!el || !active) return;
    let start: { x: number; y: number; t: number; id: number } | null = null;
    let axis: 'x' | 'y' | null = null;
    let dx = 0;
    const width = () => el.offsetWidth || 1;
    const place = (x: number, animate: boolean) => {
      el.style.transition = animate ? 'transform .28s cubic-bezier(.2,.9,.25,1)' : 'none';
      el.style.transform = x ? `translateX(${x}px)` : '';
      const a = action.current;
      if (a) a.style.opacity = String(Math.min(1, -x / 60));
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
      axis = null;
      dx = 0;
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const mx = e.clientX - start.x;
      if (!axis) {
        axis = lockAxis(mx, e.clientY - start.y);
        if (axis === 'x' && mx < 0) { try { el.setPointerCapture(e.pointerId); } catch { /* ignoré */ } } else if (axis === 'x') axis = 'y';
      }
      if (axis !== 'x') return;
      dx = mx;
      place(rowOffset(dx, width()), false);
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const ms = e.timeStamp - start.t;
      start = null;
      if (axis !== 'x') return;
      consumed.add(e);
      swallowNextClick();
      if (!rowSwipeCommits(dx, width(), ms)) { place(0, true); return; }
      if (reducedMotion()) { place(0, false); run.current?.(); return; }
      place(-width(), true);
      setTimeout(() => { run.current?.(); place(0, false); }, 220);
    };
    const cancel = () => { if (start && axis === 'x') place(0, true); start = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [active]);

  return (
    <li {...li} class={`${cls ?? 'row'}${active ? ' swipe-row' : ''}`}>
      {active && <span class="swipe-action" ref={action} aria-hidden="true"><Check width={18} height={18} />{actionLabel}</span>}
      <div class="swipe-content" ref={content}>{children}</div>
    </li>
  );
}

/** Balayage horizontal franc sur le contenu : onglet voisin. */
export function useTabSwipe(ref: MutableRef<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if ((e.pointerType === 'mouse' && e.button !== 0) || document.querySelector('dialog[open]')
        || target?.closest('input, textarea, select, .no-tab-swipe')) { start = null; return; }
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id || consumed.has(e)) { start = null; return; }
      const dir = tabSwipeDirection(e.clientX - start.x, e.clientY - start.y, e.timeStamp - start.t);
      start = null;
      const next = dir ? neighbourTab(tab.value, dir) : null;
      if (!next) return;
      swallowNextClick();
      goToTab(next);
    };
    const cancel = () => { start = null; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, []);
}
