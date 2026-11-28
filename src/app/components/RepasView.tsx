// Onglet Repas : commande Foodbag, semaine, saisie des repas du jour.
import { capitalize, formatFr, mondayOf, shiftDays } from '../../core/dates.ts';
import { BY_LABEL, BY_LONG, MEALS } from '../../core/meals.ts';
import { weeklyState } from '../../core/tasks.ts';
import type { By } from '../../core/types.ts';
import { chooseMeal, markTaskDone, toggleMealFoodbag } from '../actions.ts';
import { meals, mealsSaveState, saving, selectedDay, tasks, today } from '../state.ts';
import { Check, ChevronLeft, ChevronRight, GLYPHS } from './Icons.tsx';
import { Tile } from './primitives.tsx';

const dayName = (iso: string) => formatFr(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function FoodbagCard() {
  const st = weeklyState(tasks.value, today.value);
  if (!st) return null;
  const dayShort = (iso: string) => formatFr(iso, { weekday: 'long', day: 'numeric', month: 'short' });
  let sub: string;
  let cls = '';
  if (st.done) sub = `Prochaine commande avant le ${dayShort(st.due)} soir`;
  else if (st.days === 0) { sub = 'À commander avant ce soir'; cls = 'late'; }
  else if (st.days === 1) { sub = 'À commander avant demain soir'; cls = 'soon'; }
  else sub = `Avant le ${dayShort(st.due)} soir`;
  const busy = saving.value.has(st.task.id);
  return (
    <div id="foodbag-card" class="foodbag-card">
      <Tile glyph="bag" />
      <div class="fb-main">
        <p class="fb-title">{st.task.name}</p>
        <p class={`fb-sub ${cls}`}>{sub}</p>
      </div>
      {st.done
        ? <span class="fb-done"><Check />Commandé</span>
        : <button class="btn btn-fb" data-foodbag disabled={busy} onClick={() => void markTaskDone(st.task.id, today.value)}>Commandé</button>}
    </div>
  );
}

function WeekStrip() {
  const now = today.value;
  const sel = selectedDay.value;
  const mon = mondayOf(sel);
  const sun = shiftDays(mon, 6);
  const sameMonth = mon.slice(5, 7) === sun.slice(5, 7);
  const label = sameMonth
    ? `${formatFr(mon, { day: 'numeric' })} – ${formatFr(sun, { day: 'numeric', month: 'long' })}`
    : `${formatFr(mon, { day: 'numeric', month: 'short' })} – ${formatFr(sun, { day: 'numeric', month: 'short' })}`;
  const letters = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const go = (d: string) => { selectedDay.value = d > now ? now : d; };

  return (
    <div class="week" id="week">
      <div class="week-head">
        <button class="icon-btn small" id="week-prev" aria-label="Semaine précédente" onClick={() => go(shiftDays(sel, -7))}><ChevronLeft /></button>
        <span class="week-label" id="week-label">{label}</span>
        <button class="icon-btn small" id="week-next" aria-label="Semaine suivante" disabled={shiftDays(mon, 7) > now} onClick={() => go(shiftDays(sel, 7))}><ChevronRight /></button>
      </div>
      <div class="week-days" id="week-days" role="tablist" aria-label="Jour">
        {letters.map((l, i) => {
          const d = shiftDays(mon, i);
          const day = meals.value.days[d] ?? {};
          return (
            <button
              key={d} class={`day${d === now ? ' today' : ''}`} role="tab" data-day={d}
              aria-selected={d === sel} aria-label={dayName(d)} disabled={d > now} onClick={() => go(d)}
            >
              <span class="day-letter" aria-hidden="true">{l}</span>
              <span class="day-num">{Number(d.slice(8))}</span>
              <span class="day-dots" aria-hidden="true">
                {MEALS.map(({ key }) => {
                  const m = day[key];
                  return <span key={key} class={`dot${m ? ` ${m.by}` : ''}${m?.foodbag ? ' fb' : ''}`} />;
                })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MealList() {
  const now = today.value;
  const sel = selectedDay.value;
  const day = meals.value.days[sel] ?? {};
  const title = sel === now ? "Aujourd'hui" : sel === shiftDays(now, -1) ? 'Hier' : capitalize(dayName(sel));
  const save = mealsSaveState.value;
  const Bag = GLYPHS.bag;
  return (
    <>
      <h2 class="section-header" id="day-title">
        <span>{title}</span>
        <span class="save-state" id="save-state">{save === 'saving' ? 'Enregistrement…' : save === 'saved' ? 'Enregistré' : ''}</span>
      </h2>
      <ul class="group meals" id="meals">
        {MEALS.map(({ key, label }) => {
          const m = day[key];
          const fb = !!m?.foodbag;
          return (
            <li key={key} class={`meal${fb ? ' is-fb' : ''}`} data-meal={key}>
              <div class="meal-head">
                <span class="meal-name">{label}</span>
                <button class="chip" data-fb aria-pressed={fb} disabled={m?.by === 'na'} aria-label={`${label} : repas Foodbag`} onClick={() => toggleMealFoodbag(sel, key)}>
                  <Bag />Foodbag
                </button>
              </div>
              <div class="choice" role="group" aria-label={`Qui a préparé : ${label}`}>
                {(Object.keys(BY_LABEL) as By[]).map((by) => (
                  <button key={by} data-by={by} aria-pressed={m?.by === by} aria-label={BY_LONG[by]} onClick={() => chooseMeal(sel, key, by)}>
                    {BY_LABEL[by]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p class="footnote pad" id="meals-help">Touche à nouveau un choix pour l'effacer. Foodbag : repas plus long à préparer.</p>
    </>
  );
}

export function RepasView() {
  return (
    <section class="view" id="view-repas">
      <FoodbagCard />
      <WeekStrip />
      <MealList />
    </section>
  );
}
