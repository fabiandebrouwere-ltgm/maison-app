// Écran de démarrage (#boot dans index.html) : prend le relais de l'écran de lancement iOS,
// puis disparaît en fondu dès que l'app a de quoi s'afficher.
import { effect } from '@preact/signals';
import { loadStatus, tasks, token } from './state.ts';

/** Au-delà, on montre l'app même sans données (« Chargement… »). */
const MAX_WAIT_MS = 3000;

let done = false;
export function hideBoot(): void {
  if (done) return;
  done = true;
  const el = document.getElementById('boot');
  if (!el) return;
  // Deux images : la première vue de l'app est peinte sous l'écran de démarrage avant le fondu.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 400);
  }));
}

/** Cache local présent ou écran de connexion : tout de suite. Sinon : au premier chargement ou à la première erreur. */
export function scheduleBootHide(): void {
  if (!token.value || tasks.value) { hideBoot(); return; }
  const stop = effect(() => {
    if (tasks.value || loadStatus.value.error) { hideBoot(); queueMicrotask(() => stop()); }
  });
  setTimeout(() => { hideBoot(); stop(); }, MAX_WAIT_MS);
}
