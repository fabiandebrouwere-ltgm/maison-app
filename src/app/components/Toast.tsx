import { useEffect, useRef, useState } from 'preact/hooks';
import { toast, type ToastData } from '../state.ts';
import { reducedMotion } from './primitives.tsx';

/** Message bref en bas d'écran, avec une action facultative (Annuler, Réessayer). */
export function Toast() {
  const t = toast.value;
  const [shown, setShown] = useState<ToastData | null>(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const hide = () => {
    clearTimeout(timer.current);
    const id = toast.peek()?.id;
    if (reducedMotion()) { setShown(null); toast.value = null; return; }
    setLeaving(true);
    // Même minuterie : un message arrivé pendant la sortie l'annule, il ne doit pas disparaître avec l'ancien.
    timer.current = setTimeout(() => {
      if (toast.peek()?.id !== id) return;
      setShown(null); setLeaving(false); toast.value = null; }, 220);
  };

  useEffect(() => {
    if (!t) return;
    setShown(t);
    setLeaving(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(hide, t.duration);
    return () => clearTimeout(timer.current);
  }, [t?.id]);

  if (!shown) return null;
  return (
    <div key={shown.id} id="toast" class={`toast${shown.error ? ' error' : ''}${leaving ? ' leaving' : ''}`} role="status" aria-live="polite">
      <svg class="toast-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" opacity=".22" />
        <path class="toast-check" d="m7.5 12.4 3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span id="toast-text">{shown.text}</span>
      {shown.action && (
        <button type="button" id="toast-action" class="toast-action" onClick={() => { const run = shown.action!.run; hide(); run(); }}>
          {shown.action.label}
        </button>
      )}
    </div>
  );
}
