// Onglet Statistiques : parts préparées par moi, répartition par repas, totaux.
import { useState } from 'preact/hooks';
import { plural } from '../../core/dates.ts';
import { computeStats, cookedShare, foodbagShare, MEALS, type Counts, type Period } from '../../core/meals.ts';
import { formatFr } from '../../core/dates.ts';
import { formatMinutes, timeStats, type TimePeriod } from '../../core/poolTime.ts';
import { removePoolLogEntry } from '../actions.ts';
import { meals, period, pool, poolPeriod, statsSection, today } from '../state.ts';
import { MiniRing, Segmented } from './primitives.tsx';

const pct = (share: number | null) => (share === null ? '—' : new Intl.NumberFormat('fr-BE', { style: 'percent', maximumFractionDigits: 0 }).format(share));

const PERIODS: ReadonlyArray<{ value: Period; label: string }> = [
  { value: '7', label: '7 jours' },
  { value: '30', label: '30 jours' },
  { value: 'all', label: 'Tout' },
];

function BarRow({ label, c, index }: { label: string; c: Counts; index: number }) {
  const [open, setOpen] = useState(false);
  const total = c.me + c.other + c.na;
  const detail = `Moi ${c.me}, quelqu'un d'autre ${c.other}, N.A. ${c.na}`;
  const seg = (n: number, color: string) => (n ? <i style={{ flexGrow: n, background: `var(${color})` }} /> : null);
  return (
    <button class="bar-row" data-row={index} aria-expanded={open} title={detail} onClick={() => setOpen(!open)}>
      <span class="bar-row-head"><span>{label}</span><strong>{pct(cookedShare(c))} moi</strong></span>
      <span class="stack" role="img" aria-label={`${label} : ${detail}`}>
        {total ? <>{seg(c.me, '--c-me')}{seg(c.other, '--c-other')}{seg(c.na, '--c-na')}</> : null}
      </span>
      {open && (
        <span class="bar-detail">
          {detail}{c.fbMe + c.fbOther ? ` ; Foodbag : ${c.fbMe} par moi, ${c.fbOther} par quelqu'un d'autre` : ''}.
        </span>
      )}
    </button>
  );
}

const SECTIONS = [{ value: 'repas' as const, label: 'Repas' }, { value: 'piscine' as const, label: 'Piscine' }];
const POOL_PERIODS: ReadonlyArray<{ value: TimePeriod; label: string }> = [
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
  { value: 'year', label: 'Année' },
];
const CURRENT: Record<TimePeriod, string> = { week: 'cette semaine', month: 'ce mois-ci', year: 'cette année' };
const PREVIOUS: Record<TimePeriod, string> = { week: 'la semaine dernière', month: 'le mois dernier', year: "l'an dernier" };

/** Barres des périodes récentes (la dernière = période en cours, mise en avant). */
function TimeBars({ history }: { history: Array<{ start: string; label: string; minutes: number }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(60, ...history.map((h) => h.minutes));
  const shown = picked ?? history.length - 1;
  return (
    <div class="time-bars" role="img" aria-label={history.map((h) => `${h.label} : ${formatMinutes(h.minutes)}`).join(', ')}>
      <div class="tb-value" aria-hidden="true">{history[shown]!.label} : <strong>{history[shown]!.minutes ? formatMinutes(history[shown]!.minutes) : '0 min'}</strong></div>
      <div class="tb-plot">
        {history.map((h, i) => (
          <button type="button" key={h.start} class={`tb-col${i === history.length - 1 ? ' current' : ''}${i === shown ? ' picked' : ''}`}
            aria-label={`${h.label} : ${formatMinutes(h.minutes)}`} onClick={() => setPicked(i === picked ? null : i)}>
            <span class="tb-bar" style={{ height: `${h.minutes ? Math.max(4, (h.minutes / max) * 100) : 0}%` }} />
          </button>
        ))}
      </div>
      <div class="tb-axis" aria-hidden="true">{history.map((h) => <span key={h.start}>{h.label}</span>)}</div>
    </div>
  );
}

function PoolTimeStats() {
  const p = pool.value;
  const per = poolPeriod.value;
  const s = timeStats(p?.log ?? [], per, today.value);
  const delta = s.current - s.previous;
  return (
    <>
      <Segmented id="pool-period" name="pool-period" class="period" label="Période" value={per} options={POOL_PERIODS} onChange={(v) => { poolPeriod.value = v; }} />
      <div class="metric pool-time" id="pool-time">
        <span class="metric-pct" id="pool-time-total">{s.current ? formatMinutes(s.current) : '0 min'}</span>
        <p class="metric-label">Entretien de la piscine {CURRENT[per]}</p>
        <p class="metric-sub" id="pool-time-compare">
          {s.previous || s.current
            ? `${formatMinutes(s.previous)} ${PREVIOUS[per]}${delta ? ` (${delta > 0 ? '+' : '−'}${formatMinutes(Math.abs(delta))})` : ''}`
            : 'Note le temps passé quand tu marques une opération comme faite.'}
        </p>
      </div>
      <h2 class="section-header">Historique</h2>
      <div class="card"><TimeBars history={s.history} /></div>
      <h2 class="section-header">Par opération, {CURRENT[per]}</h2>
      {s.byOperation.length
        ? (
          <dl class="group facts" id="pool-by-op">
            {s.byOperation.map((o) => <div key={o.label}><dt>{o.label}{o.count > 1 ? ` (${o.count} fois)` : ''}</dt><dd>{formatMinutes(o.minutes)}</dd></div>)}
          </dl>
        )
        : <p class="footnote pad">Aucune opération notée {CURRENT[per]}.</p>}
      {s.entries.length > 0 && (
        <>
          <h2 class="section-header">Opérations notées</h2>
          <ul class="group" id="pool-entries">
            {s.entries.map((e) => (
              <li class="row static" key={e.id} data-entry={e.id}>
                <span class="row-main">
                  <span class="row-title">{e.label}</span>
                  <span class="row-sub">{formatFr(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                </span>
                <span class="row-value">{formatMinutes(e.minutes)}</span>
                <button type="button" class="icon-btn small delete-entry" aria-label={`Supprimer ${e.label} du ${e.date}`} onClick={() => void removePoolLogEntry(e.id)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function StatsView() {
  return (
    <section class="view" id="view-stats">
      <Segmented id="stats-section" name="stats-section" class="period" label="Statistiques" value={statsSection.value} options={SECTIONS} onChange={(v) => { statsSection.value = v; }} />
      {statsSection.value === 'piscine' ? <PoolTimeStats /> : <MealStats />}
    </section>
  );
}

function MealStats() {
  const s = computeStats(meals.value, period.value, today.value);
  const { all } = s;
  const fbTotal = all.fbMe + all.fbOther;
  const cookTotal = all.me + all.other;
  return (
    <>
      <Segmented id="period" name="period" class="period" label="Période" value={period.value} options={PERIODS} onChange={(v) => { period.value = v; }} />
      <div class="metrics" id="metrics">
        <div class="metric">
          <div class="metric-top"><MiniRing fraction={foodbagShare(all)} color="var(--fb)" /><span class="metric-pct">{pct(foodbagShare(all))}</span></div>
          <div>
            <p class="metric-label">Foodbag préparés par moi</p>
            <p class="metric-sub">{fbTotal ? `${all.fbMe} sur ${fbTotal} repas Foodbag` : 'Aucun repas Foodbag sur la période'}</p>
          </div>
        </div>
        <div class="metric">
          <div class="metric-top"><MiniRing fraction={cookedShare(all)} color="var(--c-me)" /><span class="metric-pct">{pct(cookedShare(all))}</span></div>
          <div>
            <p class="metric-label">Repas préparés par moi</p>
            <p class="metric-sub">{cookTotal ? `${all.me} sur ${cookTotal} repas, hors N.A.` : 'Aucun repas saisi sur la période'}</p>
          </div>
        </div>
      </div>

      <h2 class="section-header">Qui a cuisiné, par repas</h2>
      <div class="card chart-card" id="by-meal">
        {s.logged === 0
          ? <p class="empty-chart">Saisis tes repas dans l'onglet Repas pour voir la répartition.</p>
          : (
            <>
              <div class="legend">
                <span><i class="swatch" style={{ background: 'var(--c-me)' }} />Moi</span>
                <span><i class="swatch" style={{ background: 'var(--c-other)' }} />Quelqu'un d'autre</span>
                <span><i class="swatch" style={{ background: 'var(--c-na)' }} />N.A.</span>
              </div>
              {MEALS.map(({ key, label }, i) => <BarRow key={key} label={label} c={s.byMeal[key]} index={i} />)}
              <BarRow label="Tous les repas" c={all} index={3} />
            </>
          )}
      </div>

      <h2 class="section-header">Totaux</h2>
      <dl class="group facts" id="totals">
        <div><dt>Préparés par moi</dt><dd>{all.me}</dd></div>
        <div><dt>Par quelqu'un d'autre</dt><dd>{all.other}</dd></div>
        <div><dt>N.A. (resto, invité…)</dt><dd>{all.na}</dd></div>
        <div><dt>Foodbag préparés par moi</dt><dd>{all.fbMe}</dd></div>
        <div><dt>Foodbag par quelqu'un d'autre</dt><dd>{all.fbOther}</dd></div>
      </dl>
      <p class="footnote pad" id="coverage">{plural(s.logged, 'repas saisi', 'repas saisis')} sur {s.possible} possibles pour la période.</p>
    </>
  );
}
