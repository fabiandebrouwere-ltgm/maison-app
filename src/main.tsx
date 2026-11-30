import { render } from 'preact';
import { App } from './app/App.tsx';
import { flushMeals } from './app/actions.ts';
import { scheduleBootHide } from './app/boot.ts';
import { storage } from './app/services/storage.ts';
import { showToast, toast, updateReady } from './app/state.ts';
import { reloadDecision } from './app/update.ts';
import './styles.css';

// Clés de la version précédente (avant la refonte) : le jeton et la clé de notification sont repris tels quels.
storage.remove('cache');
storage.remove('meals');

render(<App />, document.getElementById('root')!);
scheduleBootHide();

// Service worker (hors ligne + notifications), seulement sur la version publiée.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Une nouvelle version prend la main. On ne recharge pas sous les doigts de Fabian :
  // tout de suite si l'app vient d'être rouverte (ou est en arrière-plan), sinon au prochain retour.
  const hadController = !!navigator.serviceWorker.controller;
  let visibleSince = performance.now();
  let interacted = false;
  let reloading = false;
  const reloadNow = async () => {
    if (reloading) return;
    reloading = true;
    await flushMeals().catch(() => {});
    location.reload();
  };
  document.addEventListener('pointerdown', () => { interacted = true; }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    visibleSince = performance.now();
    interacted = false;
    if (updateReady.value) void reloadNow();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    const decision = reloadDecision({
      hidden: document.hidden,
      msSinceVisible: performance.now() - visibleSince,
      interacted,
      sheetOpen: !!document.querySelector('dialog[open]'),
    });
    if (decision === 'now') { void reloadNow(); return; }
    updateReady.value = true;
    // Pas par-dessus un toast en cours (il porte peut-être « Annuler »).
    if (!toast.value) showToast('Nouvelle version prête.', { action: { label: 'Recharger', run: () => void reloadNow() }, duration: 8000 });
  });
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
    .then((reg) => {
      // L'app installée reste souvent en mémoire : on cherche une mise à jour à chaque retour au premier plan.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
    })
    .catch(() => {});
}
