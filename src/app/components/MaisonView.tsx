// Onglet Maison : invitation aux notifications, prochaine échéance, liste des tâches.
import { useLayoutEffect, useRef } from 'preact/hooks';
import { longDate } from '../../core/dates.ts';
import { isMonthly, isPoolTask, leadDaysOf, relativeDuration, remainingFraction, statusOf } from '../../core/tasks.ts';
import type { MonthlyTask } from '../../core/types.ts';
import { enableNotifications, markTaskDone } from '../actions.ts';
import { listMoveTick, notif, openTaskId, saving, tasks, today } from '../state.ts';
import { Disclosure } from './Icons.tsx';
import { SwipeRow } from './Swipe.tsx';
import { reducedMotion, Ring, TaskTile } from './primitives.tsx';

const openTask = (id: string) => { if (!saving.value.has(id)) openTaskId.value = id; };

function NotifPrompt() {
  const st = notif.value;
  if (st === 'install') {
    return (
      <div id="prompt" class="prompt">
        <p><strong>Installe l'app pour les rappels</strong>Partager → Sur l'écran d'accueil, puis ouvre Maison depuis son icône.</p>
      </div>
    );
  }
  if (st === 'off' || st === 'unsynced') {
    return (
      <div id="prompt" class="prompt">
        <p>
          <strong>{st === 'off' ? 'Active les rappels' : 'Rappels à réenregistrer'}</strong>
          {st === 'off' ? 'Un rappel 14 jours avant chaque échéance.' : "Cet appareil n'est plus enregistré : les rappels n'arrivent pas."}
        </p>
        <button class="btn btn-tinted" data-enable onClick={() => void enableNotifications()}>{st === 'off' ? 'Activer' : 'Réenregistrer'}</button>
      </div>
    );
  }
  return null;
}

function Hero({ task }: { task: MonthlyTask }) {
  const now = today.value;
  const s = statusOf(task, now, leadDaysOf(tasks.value));
  const n = Math.abs(s.days);
  const unit = s.days < 0
    ? <>{n > 1 ? 'jours' : 'jour'}<br />de retard</>
    : s.days === 0 ? <>aujourd'hui</> : <>{n > 1 ? 'jours' : 'jour'}<br />{n > 1 ? 'restants' : 'restant'}</>;

  // Petite animation quand la tâche mise en avant change (après « fait »).
  const ref = useRef<HTMLElement>(null);
  const prev = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && prev.current && prev.current !== task.id && !reducedMotion()) {
      el.classList.remove('swap');
      void el.offsetWidth;
      el.classList.add('swap');
    }
    prev.current = task.id;
  }, [task.id]);

  return (
    <section id="hero" class="hero" ref={ref} aria-live="polite">
      <div class="hero-top">
        <Ring fraction={remainingFraction(task, now)} kind={s.kind === 'ok' ? '' : s.kind} animKey={`${task.id}|${task.due}`} label={s.text}>
          <span class="ring-num">{n}</span><span class="ring-unit">{unit}</span>
        </Ring>
        <div>
          <p class="hero-kicker"><TaskTile task={task} /><span>{task.category ?? 'Prochaine échéance'}</span></p>
          <h2 class="hero-name">{task.name}</h2>
          <p class={`hero-when ${s.kind === 'ok' ? '' : s.kind}`}>{s.kind === 'ok' ? `Avant le ${longDate(task.due)}` : s.text}</p>
        </div>
      </div>
      <button class="btn btn-primary btn-block" data-open={task.id} disabled={saving.value.has(task.id)} onClick={() => openTask(task.id)}>
        Marquer comme fait
      </button>
    </section>
  );
}

/** Liste des tâches suivantes ; les lignes glissent à leur nouvelle place après « fait » (FLIP). */
function TaskList({ items }: { items: MonthlyTask[] }) {
  const now = today.value;
  const lead = leadDaysOf(tasks.value);
  const list = useRef<HTMLUListElement>(null);
  const positions = useRef(new Map<string, number>());
  const tick = listMoveTick.value;
  const lastTick = useRef(tick);

  useLayoutEffect(() => {
    const rows = list.current?.querySelectorAll<HTMLElement>('[data-key]') ?? [];
    const animate = tick !== lastTick.current && !reducedMotion();
    const next = new Map<string, number>();
    rows.forEach((el) => {
      // Position dans la liste, pas à l'écran : ni le défilement ni le recul derrière une feuille ne la faussent.
      const top = el.offsetTop;
      const key = el.dataset.key ?? '';
      next.set(key, top);
      if (!animate) return;
      const prev = positions.current.get(key);
      if (prev === undefined) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
      else if (Math.abs(prev - top) > 1) el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
    });
    positions.current = next;
    lastTick.current = tick;
  });

  return (
    <ul id="list" class="group" ref={list}>
      {items.map((t) => {
        const s = statusOf(t, now, lead);
        return (
          <SwipeRow key={t.id} data-key={t.id} disabled={saving.value.has(t.id)} onSwipe={() => void markTaskDone(t.id, today.value)}>
            <button class="row-link" data-open={t.id} onClick={() => openTask(t.id)}>
              <TaskTile task={t} />
              <span class="row-main">
                <span class="row-title">{t.name}</span>
                <span class={`row-sub ${s.kind === 'ok' ? '' : s.kind}`}>{s.text}</span>
              </span>
              {s.kind === 'ok' && <span class="row-value">{relativeDuration(s.days)}</span>}
              <Disclosure />
            </button>
          </SwipeRow>
        );
      })}
    </ul>
  );
}

export function MaisonView() {
  const doc = tasks.value;
  // Les tâches de la piscine vivent dans l'onglet Piscine.
  const items = (doc?.tasks ?? []).filter((t) => isMonthly(t) && !isPoolTask(t)).sort((a, b) => a.due.localeCompare(b.due)) as MonthlyTask[];
  const [first, ...rest] = items;
  return (
    <section class="view" id="view-maison">
      <NotifPrompt />
      {first
        ? <Hero task={first} />
        : <section class="hero"><p class="empty">{doc ? "Aucune tâche pour l'instant. Demande à Claude d'en ajouter une." : 'Chargement…'}</p></section>}
      {rest.length > 0 && <h2 class="section-header" id="upcoming-header">À venir</h2>}
      <TaskList items={rest} />
    </section>
  );
}
