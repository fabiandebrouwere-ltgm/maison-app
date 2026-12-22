// Éléments d'interface réutilisables.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Task } from '../../core/types.ts';
import { GLYPHS, type GlyphName } from './Icons.tsx';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- tuile de catégorie ----------
// Teintes accordées entre elles ; toutes ≥ 3,8:1 avec le glyphe blanc.
const CATEGORIES: Record<string, { glyph: GlyphName; tint: string }> = {
  'eau de pluie': { glyph: 'drop', tint: '#3b78b8' },
  piscine: { glyph: 'waves', tint: '#3f8f84' },
  sport: { glyph: 'shoe', tint: '#c2622d' },
  app: { glyph: 'key', tint: '#6d6488' },
  repas: { glyph: 'bag', tint: '#14804a' },
};
export const categoryOf = (t: Pick<Task, 'category'>) => CATEGORIES[(t.category ?? '').toLowerCase()] ?? { glyph: 'check' as const, tint: '#8a8580' };

export function Tile({ glyph, tint, class: cls = '' }: { glyph: GlyphName; tint?: string; class?: string }) {
  const G = GLYPHS[glyph];
  return <span class={`tile ${cls}`} style={tint ? { '--tile': tint } : undefined}><G /></span>;
}

export const TaskTile = ({ task, class: cls }: { task: Pick<Task, 'category'>; class?: string }) => {
  const c = categoryOf(task);
  return <Tile glyph={c.glyph} tint={c.tint} {...(cls ? { class: cls } : {})} />;
};

// ---------- anneau (compte à rebours) ----------
/**
 * L'arc représente la part de temps restante ; il ne s'anime que quand `animKey` change
 * (nouvelle tâche affichée), pas à chaque actualisation.
 */
const animatedKeys = new Set<string>();

export function Ring({ fraction, kind, animKey, children, label }: {
  fraction: number; kind: string; animKey: string; label: string; children: ComponentChildren;
}) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const bar = useRef<SVGCircleElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const target = String(circ * (1 - fraction));
    if (animatedKeys.has(animKey) || reducedMotion()) {
      el.style.transition = 'none';
      el.style.strokeDashoffset = target;
    } else {
      el.style.transition = 'none';
      el.style.strokeDashoffset = String(circ);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.style.transition = '';
        el.style.strokeDashoffset = target;
      }));
    }
    animatedKeys.add(animKey);
  }, [animKey, fraction, circ]);
  return (
    <div class={`ring ${kind}`} role="img" aria-label={label}>
      <svg viewBox="0 0 112 112">
        <circle class="track" cx="56" cy="56" r={r} />
        <circle ref={bar} class="bar" cx="56" cy="56" r={r} stroke-dasharray={circ} />
      </svg>
      <div class="ring-label">{children}</div>
    </div>
  );
}

export function MiniRing({ fraction, color }: { fraction: number | null; color: string }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg class="mini-ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle class="track" cx="22" cy="22" r={r} />
      <circle class="bar" cx="22" cy="22" r={r} style={{ stroke: color }} stroke-dasharray={c} stroke-dashoffset={c * (1 - (fraction ?? 0))} />
    </svg>
  );
}

// ---------- contrôle segmenté ----------
export function Segmented<T extends string>({ id, name, value, options, onChange, label, class: cls = '' }: {
  id?: string; name: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (v: T) => void; label: string; class?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div id={id} class={`segmented ${cls}`} role="radiogroup" aria-label={label} style={{ '--i': String(index), '--n': String(options.length) }}>
      <span class="seg-thumb" aria-hidden="true" />
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

// ---------- feuille (bottom sheet) ----------
export interface DragHandle {
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
}

/**
 * <dialog> modal qui glisse depuis le bas. Fermeture animée par Fermer, Échap, toucher le fond
 * ou glisser vers le bas depuis la poignée. `onClosed` reçoit la valeur de fermeture.
 */
export function Sheet({ id, open, onClosed, labelledBy, children }: {
  id: string;
  open: boolean;
  onClosed: (value: string) => void;
  labelledBy: string;
  children: (close: (value?: string) => void, dragHandle: DragHandle) => ComponentChildren;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);

  const finish = (value: string) => {
    const dlg = ref.current;
    if (!dlg) return;
    closing.current = false;
    dlg.classList.remove('closing', 'dragging', 'snap');
    dlg.style.transform = '';
    dlg.style.removeProperty('--drag');
    if (dlg.open) dlg.close(value);
    if (!document.querySelector('dialog.sheet[open]')) document.documentElement.classList.remove('locked');
    onClosed(value);
  };

  const close = (value = 'cancel') => {
    const dlg = ref.current;
    if (!dlg?.open || closing.current) return;
    closing.current = true;
    if (reducedMotion()) { finish(value); return; }
    dlg.classList.add('closing');
    const done = () => { if (closing.current) finish(value); };
    dlg.addEventListener('animationend', done, { once: true });
    setTimeout(done, 400); // filet de sécurité si l'animation ne se déclenche pas
  };

  useLayoutEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      closing.current = false;
      dlg.classList.remove('closing', 'snap');
      document.documentElement.classList.add('locked');
      dlg.showModal();
    } else if (!open && dlg.open) {
      close();
    }
  }, [open]);

  // Glisser vers le bas depuis la poignée ou l'en-tête.
  const drag = useRef<{ y: number; lastY: number; lastT: number; v: number } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    const dlg = ref.current;
    if (!dlg) return;
    drag.current = { y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
    dlg.classList.add('dragging');
    dlg.classList.remove('snap');
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    const dlg = ref.current;
    if (!d || !dlg) return;
    d.v = (e.clientY - d.lastY) / Math.max(1, e.timeStamp - d.lastT);
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    dlg.style.transform = `translateY(${Math.max(0, e.clientY - d.y)}px)`;
  };
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    const dlg = ref.current;
    if (!d || !dlg) return;
    drag.current = null;
    const dy = Math.max(0, e.clientY - d.y);
    dlg.classList.remove('dragging');
    if (dy > 110 || (dy > 30 && d.v > 0.6)) {
      dlg.style.setProperty('--drag', `${dy}px`);
      close();
    } else {
      dlg.classList.add('snap');
      dlg.style.transform = '';
    }
  };
  const handle: DragHandle = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };

  return (
    <dialog
      ref={ref}
      id={id}
      class="sheet"
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div class="sheet-inner">
        <div class="grabber" aria-hidden="true" {...handle} />
        {open || ref.current?.open ? children(close, handle) : null}
      </div>
    </dialog>
  );
}

// ---------- durée (minutes) ----------
/** Choix rapide de durée + saisie libre. `value` null = pas de durée. */
export function DurationPicker({ value, onChange, quick, label = 'Temps passé', optional = true }: {
  value: number | null; onChange: (v: number | null) => void; quick: readonly number[]; label?: string; optional?: boolean;
}) {
  // Texte saisi gardé tel quel : « 5 » puis « 50 » passe par une durée rapide, le champ ne doit pas se vider.
  const [text, setText] = useState('');
  return (
    <fieldset class="duration">
      <legend class="when-label">{label}{optional ? ' (facultatif)' : ''}</legend>
      <div class="duration-chips" role="group" aria-label={label}>
        {quick.map((m) => (
          <button type="button" key={m} class="dchip" aria-pressed={value === m} onClick={() => { setText(''); onChange(value === m ? null : m); }}>
            {m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`}
          </button>
        ))}
      </div>
      <label class="duration-custom">
        <span>Autre</span>
        <input type="text" inputMode="numeric" enterKeyHint="done" class="duration-input" placeholder="min" aria-label={`${label} en minutes`}
          value={text}
          onInput={(e) => {
            const digits = e.currentTarget.value.replace(/\D/g, '').slice(0, 5);
            const n = digits ? Math.min(Number(digits), 1440) : 0;
            const next = digits ? String(n) : '';
            // Caractère refusé : l'état ne change pas, il faut remettre le champ d'accord avec lui.
            e.currentTarget.value = next;
            setText(next);
            onChange(n > 0 ? n : null);
          }} />
        <span>min</span>
      </label>
    </fieldset>
  );
}
