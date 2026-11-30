import { useEffect } from 'preact/hooks';
import { parseLink, type LinkTarget } from '../core/links.ts';
import { flushMeals, load, refreshNotif } from './actions.ts';
import { setBadge } from './services/push.ts';
import { appBadge, loadStatus, openPoolTaskId, openTaskId, pendingLink, pool, poolStatus, refreshToday, selectedDay, tab, TAB_TITLES, tasks, today, token } from './state.ts';
import { PullToRefresh, TabBar, TitleBar } from './components/Chrome.tsx';
import { MaisonView } from './components/MaisonView.tsx';
import { EquipmentSheet, OperationSheet, PiscineView, PoolTaskSheet, ReadingSheet } from './components/PiscineView.tsx';
import { RepasView } from './components/RepasView.tsx';
import { Setup } from './components/Setup.tsx';
import { SettingsSheet, TaskSheet } from './components/Sheets.tsx';
import { StatsView } from './components/StatsView.tsx';
import { Toast } from './components/Toast.tsx';
import { reducedMotion } from './components/primitives.tsx';

/**
 * Ouvre l'onglet du lien et, s'il vise une tâche, sa feuille « Marquer comme fait ».
 * Retourne false si les données ne sont pas encore là (le lien sera réessayé après le chargement).
 */
function openLink(link: LinkTarget): boolean {
  tab.value = link.tab;
  if (!link.open) return true;
  // L'adresse redevient #onglet : un nouveau toucher sur la même notification sera de nouveau détecté.
  history.replaceState(null, '', `#${link.tab}`);
  const { kind, id } = link.open;
  if (kind === 'tache') {
    if (!tasks.value) return false;
    if (tasks.value.tasks.some((t) => t.id === id)) openTaskId.value = id;
    return true;
  }
  if (!pool.value) return false;
  // Une tâche d'entretien redevenue « rien à faire » n'est pas ouverte : l'onglet suffit.
  if (poolStatus.value?.tasks.some((t) => t.id === id && t.level !== 'ok')) openPoolTaskId.value = id;
  return true;
}

const follow = (link: LinkTarget) => { pendingLink.value = openLink(link) ? null : link; };

function Shell() {
  const current = tab.value;

  useEffect(() => {
    follow(parseLink(location.hash));
    const onHash = () => follow(parseLink(location.hash));
    // Toucher une notification alors que l'app est déjà ouverte : le service worker envoie l'adresse.
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: unknown; hash?: unknown } | null;
      if (d?.type === 'open-link' && typeof d.hash === 'string') follow(parseLink(d.hash));
    };
    const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    sw?.addEventListener('message', onMessage);
    // Retour au premier plan : relire ; passage en arrière-plan : envoyer les saisies en attente.
    const onVisibility = () => {
      if (document.hidden) { void flushMeals(); return; }
      refreshToday();
      void load();
    };
    const onPageHide = () => void flushMeals();
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    // iOS n'applique :active qu'avec un écouteur tactile.
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    void load();
    void refreshNotif();
    return () => {
      window.removeEventListener('hashchange', onHash);
      sw?.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('touchstart', noop);
    };
  }, []);

  // Lien de notification arrivé avant les données : appliqué dès le chargement.
  const waiting = pendingLink.value;
  useEffect(() => { if (waiting) follow(waiting); }, [waiting, tasks.value, pool.value]);

  // Pastille de l'icône : tenue à jour à chaque changement (chargement, « Fait », Annuler, nouveau jour).
  // setBadge ne fait rien sans l'autorisation des notifications.
  const badge = appBadge.value;
  const loaded = !!tasks.value;
  useEffect(() => { if (loaded) void setBadge(badge); }, [badge, loaded]);

  // Changement d'onglet : titre, défilement, envoi des repas en attente.
  useEffect(() => {
    // Lien de notification encore en attente des données : abandonné si on a changé d'onglet entre-temps.
    if (pendingLink.value && pendingLink.value.tab !== tab.value) pendingLink.value = null;
    document.title = current === 'maison' ? 'Maison' : `${TAB_TITLES[current]} – Maison`;
    window.scrollTo(0, 0);
    if (current === 'repas' && selectedDay.value > today.value) selectedDay.value = today.value;
    if (current !== 'repas') void flushMeals();
    const v = document.getElementById(`view-${current}`);
    if (v && !reducedMotion()) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
  }, [current]);

  const status = loadStatus.value;
  return (
    <>
      <PullToRefresh />
      <main id="app" class="app">
        <TitleBar />
        {current === 'maison' && <MaisonView />}
        {current === 'piscine' && <PiscineView />}
        {current === 'repas' && <RepasView />}
        {current === 'stats' && <StatsView />}
        <p id="status" class={`status${status.error ? ' error' : ''}`} role="status">
          {status.error ? status.text : status.at ? `Mis à jour à ${new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit' }).format(status.at)}` : ''}
        </p>
      </main>
      <TabBar />
      <TaskSheet />
      <SettingsSheet />
      <PoolTaskSheet />
      <ReadingSheet />
      <EquipmentSheet />
      <OperationSheet />
    </>
  );
}

export function App() {
  return (
    <>
      {token.value ? <Shell /> : <Setup />}
      <Toast />
    </>
  );
}
