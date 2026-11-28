import { useEffect } from 'preact/hooks';
import { flushMeals, load, refreshNotif } from './actions.ts';
import { loadStatus, refreshToday, selectedDay, tab, TAB_TITLES, TABS, today, token, type Tab } from './state.ts';
import { PullToRefresh, TabBar, TitleBar } from './components/Chrome.tsx';
import { MaisonView } from './components/MaisonView.tsx';
import { EquipmentSheet, OperationSheet, PiscineView, PoolTaskSheet, ReadingSheet } from './components/PiscineView.tsx';
import { RepasView } from './components/RepasView.tsx';
import { Setup } from './components/Setup.tsx';
import { SettingsSheet, TaskSheet } from './components/Sheets.tsx';
import { StatsView } from './components/StatsView.tsx';
import { Toast } from './components/Toast.tsx';
import { reducedMotion } from './components/primitives.tsx';

const tabFromHash = (): Tab => {
  const h = location.hash.slice(1);
  return (TABS as readonly string[]).includes(h) ? (h as Tab) : 'maison';
};

function Shell() {
  const current = tab.value;

  useEffect(() => {
    tab.value = tabFromHash();
    const onHash = () => { tab.value = tabFromHash(); };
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
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('touchstart', noop);
    };
  }, []);

  // Changement d'onglet : titre, défilement, envoi des repas en attente.
  useEffect(() => {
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
