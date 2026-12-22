// Habillage commun : grand titre, barre compacte, barre d'onglets, tirer pour actualiser.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { weeklyState } from '../../core/tasks.ts';
import { load } from '../actions.ts';
import { goToTab } from '../navigation.ts';
import { settingsOpen, tab, TAB_TITLES, tasks, today, type Tab } from '../state.ts';
import { Gear, TabHouse, TabMeals, TabPool, TabStats } from './Icons.tsx';
import { poolRows } from './PiscineView.tsx';
import { reducedMotion } from './primitives.tsx';

const openSettings = () => { settingsOpen.value = true; };

/** Grand titre sorti de l'écran : la barre compacte prend le relais. */
const compactTitle = signal(false);

/** Hors de <main>, qui recule derrière les feuilles : un élément fixe y perdrait sa position. */
export function NavBar() {
  const compact = compactTitle.value;
  return (
    <header id="navbar" class={`navbar${compact ? ' show' : ''}`}>
      <span class="navbar-title" aria-hidden="true">{TAB_TITLES[tab.value]}</span>
      <button class="icon-btn navbar-btn" aria-label="Réglages" tabIndex={compact ? 0 : -1} onClick={openSettings}><Gear /></button>
    </header>
  );
}

export function TitleBar() {
  const title = TAB_TITLES[tab.value];
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!row.current || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => { compactTitle.value = !e?.isIntersecting; }, { rootMargin: '-44px 0px 0px 0px' });
    io.observe(row.current);
    return () => io.disconnect();
  }, []);
  return (
    <div class="title-row" id="title-row" ref={row}>
      <h1 class="large-title" id="large-title">{title}</h1>
      <button class="icon-btn" id="open-settings" aria-label="Réglages" onClick={openSettings}><Gear /></button>
    </div>
  );
}

const TABS: ReadonlyArray<{ id: Tab; label: string; Icon: typeof TabHouse }> = [
  { id: 'maison', label: 'Maison', Icon: TabHouse },
  { id: 'piscine', label: 'Piscine', Icon: TabPool },
  { id: 'repas', label: 'Repas', Icon: TabMeals },
  { id: 'stats', label: 'Stats', Icon: TabStats },
];

export function TabBar() {
  const urgent = weeklyState(tasks.value, today.value)?.urgent ?? false;
  const poolUrgent = poolRows().some((t) => t.level === 'urgent');
  const index = Math.max(0, TABS.findIndex((t) => t.id === tab.value));
  const lens = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);

  // La lentille glisse vers le nouvel onglet en s'étirant, comme une goutte, puis se pose avec un léger rebond.
  useLayoutEffect(() => {
    const el = lens.current;
    const from = prev.current;
    prev.current = index;
    if (!el || from === null || from === index || reducedMotion() || !el.animate) return;
    const w = el.offsetWidth;
    const a = from * w;
    const b = index * w;
    const stretch = 1 + Math.min(0.35, Math.abs(index - from) * 0.18);
    el.animate(
      [
        { transform: `translateX(${a}px) scale(1, 1)` },
        { transform: `translateX(${a + (b - a) * 0.55}px) scale(${stretch}, ${2 - stretch})`, offset: 0.45 },
        { transform: `translateX(${b}px) scale(1, 1)` },
      ],
      { duration: 480, easing: 'cubic-bezier(.3, 1.25, .45, 1)' },
    );
  }, [index]);

  return (
    <nav class="tabbar" id="tabbar" aria-label="Sections" style={{ '--tabs': String(TABS.length) }}>
      <span class="tab-lens" ref={lens} aria-hidden="true" style={{ '--i': String(index) }} />
      {TABS.map(({ id, label, Icon }) => (
        <a
          key={id}
          href={`#${id}`}
          class="tab"
          data-tab={id}
          aria-current={tab.value === id ? 'page' : undefined}
          onClick={(e) => { e.preventDefault(); goToTab(id); }}
        >
          {id === 'repas' && urgent && <span class="tab-dot" id="repas-dot" aria-label="Commande Foodbag à passer" />}
          {id === 'piscine' && poolUrgent && <span class="tab-dot" id="piscine-dot" aria-label="Entretien piscine urgent" />}
          <Icon />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

/** Tirer la page vers le bas pour relire les données. */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState(false);
  const TRIGGER = 72;
  useEffect(() => {
    let y0: number | null = null;
    let p = 0;
    let running = false;
    const start = (e: TouchEvent) => {
      if (running || window.scrollY > 0 || document.querySelector('dialog[open]')) return;
      y0 = e.touches[0]?.clientY ?? null;
      p = 0;
      setBack(false);
    };
    const move = (e: TouchEvent) => {
      if (y0 === null) return;
      p = Math.max(0, ((e.touches[0]?.clientY ?? y0) - y0) * 0.55);
      setPull(p);
    };
    const end = async () => {
      if (y0 === null) return;
      y0 = null;
      setBack(true);
      if (p < TRIGGER) { setPull(0); return; }
      running = true;
      setBusy(true);
      await load();
      setBusy(false);
      setPull(0);
      running = false;
    };
    // Geste interrompu par iOS (appel, centre de contrôle…) : on range l'indicateur sans actualiser.
    const cancel = () => {
      if (y0 === null) return;
      y0 = null;
      setBack(true);
      setPull(0);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', cancel);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', cancel);
    };
  }, []);
  const y = busy ? 20 : Math.min(pull, 110) * 0.6 - 40;
  return (
    <div
      class={`ptr${busy ? ' loading' : ''}${back ? ' back' : ''}`}
      id="ptr"
      aria-hidden="true"
      style={{ '--pull': `${y}px`, '--pull-o': String(busy ? 1 : Math.min(1, pull / TRIGGER)), '--pull-r': `${pull * 3}deg` }}
    >
      <span class="ptr-spinner" />
    </div>
  );
}
