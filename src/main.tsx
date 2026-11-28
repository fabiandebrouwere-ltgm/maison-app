import { render } from 'preact';
import { App } from './app/App.tsx';
import { storage } from './app/services/storage.ts';
import './styles.css';

// Clés de la version précédente (avant la refonte) : le jeton et la clé de notification sont repris tels quels.
storage.remove('cache');
storage.remove('meals');

render(<App />, document.getElementById('root')!);

// Service worker (hors ligne + notifications), seulement sur la version publiée.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Une nouvelle version prend la main : on recharge une fois pour l'afficher tout de suite.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
    .then((reg) => {
      // L'app installée reste souvent en mémoire : on cherche une mise à jour à chaque retour au premier plan.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg.update().catch(() => {}); });
    })
    .catch(() => {});
}
