// Onglet Statistiques : parts préparées par moi, répartition par repas, totaux.
import { useState } from 'preact/hooks';
import { plural } from '../../core/dates.ts';
import { computeStats, cookedShare, foodbagShare, MEALS, type Counts, type Period } from '../../core/meals.ts';
import { meals, period, today } from '../state.ts';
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

export function StatsView() {
  const s = computeStats(meals.value, period.value, today.value);
  const { all } = s;
  const fbTotal = all.fbMe + all.fbOther;
  const cookTotal = all.me + all.other;
  return (
    <section class="view" id="view-stats">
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
    </section>
  );
}
