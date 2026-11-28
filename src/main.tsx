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
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}
