// Onglet Piscine : température de l'eau (estimée ou mesurée), équipement, programme d'entretien,
// alertes météo et prévisions.
import { useState } from 'preact/hooks';
import { daysBetween, formatFr, longDate, shiftDays } from '../../core/dates.ts';
import { LEVEL_LABEL, PUMP_LABEL, UV_LABEL, type Level, type PoolStatus, type PoolTask, type WaterPoint } from '../../core/pool.ts';
import { frequencyLabel, isMonthly, isPoolTask, leadDaysOf, statusOf } from '../../core/tasks.ts';
import type { MonthlyTask, PumpMode, UvMode } from '../../core/types.ts';
import { addPoolOperation, completePoolTask, markTaskDone, recordReading, refreshWeather, setEquipment } from '../actions.ts';
import { leaveTab } from '../navigation.ts';
import { formatMinutes, POOL_OPERATION_LABELS, QUICK_DURATIONS, timeStats } from '../../core/poolTime.ts';
import { equipmentOpen, openPoolTaskId, openTaskId, operationOpen, pool, poolPeriod, poolStatus, readingOpen, saving, statsSection, tab, tasks, today, weather } from '../state.ts';
import { Disclosure, Frost, Sun, Wind } from './Icons.tsx';
import { DurationPicker, Segmented, Sheet } from './primitives.tsx';
import { SwipeRow } from './Swipe.tsx';

const nf1 = new Intl.NumberFormat('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });


/** Ligne de l'onglet Piscine : tâche du programme d'entretien, ou remplacement périodique (tasks.json). */
type Row = PoolTask & { taskId?: string };

/** Remplacements périodiques de la piscine (ex. lampe UV 75 W), au même format que le programme. */
function replacementRows(): Row[] {
  const doc = tasks.value;
  const lead = leadDaysOf(doc);
  return (doc?.tasks ?? []).filter((t): t is MonthlyTask => isMonthly(t) && isPoolTask(t)).map((t) => {
    const s = statusOf(t, today.value, lead);
    const level: Level = s.kind === 'late' ? 'urgent' : s.kind === 'soon' ? 'soon' : 'ok';
    return {
      id: `task-${t.id}`,
      taskId: t.id,
      name: t.name,
      level,
      ...(s.kind === 'soon' ? { inDays: s.days } : {}),
      reason: s.kind === 'ok' ? `Prochain remplacement le ${longDate(t.due)} (${frequencyLabel(t).toLowerCase()}).` : `${s.text}.`,
    };
  });
}

/** Tout ce que l'onglet Piscine affiche, trié par urgence. */
export function poolRows(): Row[] {
  const rows: Row[] = [...(poolStatus.value?.tasks ?? []), ...replacementRows()];
  const rank: Record<Level, number> = { urgent: 3, soon: 2, possible: 1, ok: 0 };
  return rows.sort((a, b) => rank[b.level] - rank[a.level] || (a.inDays ?? 9) - (b.inDays ?? 9));
}

/**
 * Balayage « Fait » : aujourd'hui, sans durée (la feuille reste là pour l'hier ou le temps passé).
 * Pas pour le relevé : il faut saisir la température.
 */
const swipeDone = (t: Row) => {
  if (t.taskId) void markTaskDone(t.taskId, today.value);
  else void completePoolTask(t, today.value);
};

const openRow = (t: Row) => {
  if (t.taskId) openTaskId.value = t.taskId;
  // Le relevé demande une température : sa propre feuille, pas « Marquer comme fait ».
  else if (t.id === 'releve') readingOpen.value = true;
  else openPoolTaskId.value = t.id;
};

const chipText = (t: PoolTask) => {
  if (t.level === 'urgent') return 'Au plus vite';
  if (t.level === 'soon') return t.inDays === 0 ? "Aujourd'hui" : t.inDays === 1 ? "D'ici demain" : `D'ici ${t.inDays} jours`;
  if (t.level === 'possible') return 'Possible';
  return 'OK';
};

// ---------- courbe de température de l'eau (14 jours passés + 7 de prévision) ----------
function WaterChart({ series, todayIso }: { series: WaterPoint[]; todayIso: string }) {
  const pts = series.filter((p) => daysBetween(todayIso, p.date) >= -14 && daysBetween(todayIso, p.date) <= 7);
  if (pts.length < 2) return null;
  const W = 320; const H = 84; const padY = 10;
  const temps = pts.map((p) => p.waterC);
  const lo = Math.floor(Math.min(...temps) - 1); const hi = Math.ceil(Math.max(...temps) + 1);
  const x = (i: number) => (i / (pts.length - 1)) * W;
  const y = (t: number) => padY + (1 - (t - lo) / Math.max(1, hi - lo)) * (H - 2 * padY);
  const todayIdx = Math.max(0, pts.findIndex((p) => p.date === todayIso));
  const path = (from: number, to: number) => pts.slice(from, to + 1).map((p, j) => `${j ? 'L' : 'M'}${x(from + j).toFixed(1)},${y(p.waterC).toFixed(1)}`).join(' ');
  const first = pts[0]!; const last = pts.at(-1)!;
  return (
    <svg class="water-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
      aria-label={`Eau : ${nf1.format(first.waterC)} °C il y a 14 jours, ${nf1.format(pts[todayIdx]!.waterC)} °C aujourd'hui, ${nf1.format(last.waterC)} °C prévus dans 7 jours`}>
      <line class="today-line" x1={x(todayIdx)} x2={x(todayIdx)} y1="0" y2={H} />
      <path class="line past" d={path(0, todayIdx)} />
      <path class="line forecast" d={path(todayIdx, pts.length - 1)} />
      {pts.map((p, i) => (p.measured ? <circle key={p.date} class="reading" cx={x(i)} cy={y(p.waterC)} r="3.5" /> : null))}
      <circle class="now" cx={x(todayIdx)} cy={y(pts[todayIdx]!.waterC)} r="4.5" />
    </svg>
  );
}

function WaterCard({ status }: { status: PoolStatus }) {
  const { water } = status;
  const t = water.today;
  const label = water.confidence === 'measured' ? 'Eau mesurée' : 'Eau estimée';
  const hint = water.confidence === 'rough'
    ? 'Estimation approximative : fais un relevé pour la caler.'
    : water.lastReading ? `Calée sur ton relevé du ${formatFr(water.lastReading.date, { day: 'numeric', month: 'long' })}.` : '';
  return (
    <section class="hero water-card" id="water-card">
      <div class="water-top">
        <div>
          <p class="hero-kicker"><span>{label}</span></p>
          <p class="water-temp"><span id="water-temp">{t === null ? '—' : nf1.format(t)}</span><small> °C</small></p>
          {hint && <p class="water-hint">{hint}</p>}
        </div>
        <button class="btn btn-tinted" id="add-reading" onClick={() => { readingOpen.value = true; }}>Saisir un relevé</button>
      </div>
      <WaterChart series={water.series} todayIso={today.value} />
      <div class="chart-legend" aria-hidden="true">
        <span><i class="key past" />14 derniers jours</span>
        <span><i class="key forecast" />Prévision</span>
        <span><i class="key reading" />Relevé</span>
      </div>
    </section>
  );
}

/** Temps passé cette semaine (lien vers les statistiques) + saisie d'une opération libre. */
function TimeSummary() {
  const week = timeStats(pool.value?.log ?? [], 'week', today.value);
  const goStats = () => { statsSection.value = 'piscine'; poolPeriod.value = 'week'; history.replaceState(null, '', '#stats'); leaveTab('stats', true); tab.value = 'stats'; };
  return (
    <ul class="group time-summary" id="time-summary">
      <li class="row">
        <button class="row-link" id="time-week" onClick={goStats}>
          <span class="row-main"><span class="row-title">Temps passé cette semaine</span></span>
          <span class="row-value" id="time-week-value">{week.current ? formatMinutes(week.current) : '—'}</span>
          <Disclosure />
        </button>
      </li>
      <li class="row"><button type="button" class="row-btn" id="add-operation" onClick={() => { operationOpen.value = true; }}>Noter une opération</button></li>
    </ul>
  );
}

function Equipment() {
  const p = pool.value!;
  return (
    <>
      <h2 class="section-header">Équipement</h2>
      <ul class="group" id="equipment">
        <li class="row">
          <button class="row-link" id="edit-equipment" onClick={() => { equipmentOpen.value = true; }}>
            <span class="row-main"><span class="row-title">Pompe</span></span>
            <span class="row-value" id="pump-state">{PUMP_LABEL[p.equipment.pump]}</span>
            <Disclosure />
          </button>
        </li>
        <li class="row">
          <button class="row-link" onClick={() => { equipmentOpen.value = true; }}>
            <span class="row-main"><span class="row-title">Lampe UV</span></span>
            <span class="row-value" id="uv-state">{UV_LABEL[p.equipment.uv]}</span>
            <Disclosure />
          </button>
        </li>
      </ul>
    </>
  );
}

function TaskGroup({ level, tasks: rows }: { level: Level; tasks: Row[] }) {
  if (!rows.length) return null;
  return (
    <>
      <h2 class="section-header">{LEVEL_LABEL[level]}</h2>
      <ul class="group pool-tasks" data-level={level}>
        {rows.map((t) => (
          <SwipeRow key={t.id} data-task={t.id} disabled={saving.value.has(t.taskId ?? `pool-${t.id}`)} onSwipe={t.id === 'releve' ? undefined : () => swipeDone(t)}>
            <button class="row-link" onClick={() => openRow(t)} disabled={saving.value.has(t.taskId ?? `pool-${t.id}`)}>
              <span class={`level-dot ${t.level}`} aria-hidden="true" />
              <span class="row-main">
                <span class="row-title">{t.name}</span>
                <span class="row-sub">{t.reason}</span>
              </span>
              {/* Le titre du groupe dit déjà « Au plus vite » ou « Possible » : seul le délai apporte quelque chose. */}
              {t.level === 'soon' && <span class="level-delay">{chipText(t)}</span>}
              <Disclosure />
            </button>
          </SwipeRow>
        ))}
      </ul>
    </>
  );
}

function Alerts({ status }: { status: PoolStatus }) {
  if (!status.alerts.length) return null;
  const Icon = { frost: Frost, heat: Sun, wind: Wind } as const;
  return (
    <>
      <h2 class="section-header">Alertes météo</h2>
      <ul class="group" id="alerts">
        {status.alerts.map((a) => {
          const I = Icon[a.kind];
          return <li class={`row static alert ${a.kind}`} key={`${a.kind}-${a.date}`}><I /><span class="row-main"><span class="row-title">{a.text}</span></span></li>;
        })}
      </ul>
    </>
  );
}

function Forecast({ status }: { status: PoolStatus }) {
  if (!status.forecast.length) return null;
  return (
    <>
      <h2 class="section-header">7 prochains jours</h2>
      <div class="card forecast" id="forecast" role="table" aria-label="Prévisions">
        <div role="row" class="fc-head">
          <span role="columnheader" />
          <span role="columnheader">Air</span>
          <span role="columnheader">Eau</span>
        </div>
        {status.forecast.slice(0, 7).map((d) => {
          const n = daysBetween(today.value, d.date);
          const name = n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : formatFr(d.date, { weekday: 'long' });
          return (
            <div role="row" class="fc-row" key={d.date}>
              <span role="cell" class="fc-day">{name.charAt(0).toUpperCase() + name.slice(1)}
                {d.tMin <= (pool.value?.settings.frostC ?? 0) && <span class="fc-flag frost" title="Gel"><Frost /></span>}
                {d.gustMax >= (pool.value?.settings.windGustKmh ?? 60) && <span class="fc-flag wind" title="Vent fort"><Wind /></span>}
              </span>
              <span role="cell" class="fc-air">{nf0.format(d.tMin)}° / {nf0.format(d.tMax)}°</span>
              <span role="cell" class="fc-water">{d.waterC === null ? '—' : `${nf1.format(d.waterC)}°`}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function PiscineView() {
  const p = pool.value;
  if (!p) {
    return (
      <section class="view" id="view-piscine">
        <section class="hero"><p class="empty">Le fichier <code>data/pool.json</code> n'existe pas encore dans le repo privé.</p></section>
      </section>
    );
  }
  const status = poolStatus.value!;
  const rows = poolRows();
  const groups = (['urgent', 'soon', 'possible'] as Level[]).map((l) => [l, rows.filter((t) => t.level === l)] as const);
  const ok = rows.filter((t) => t.level === 'ok');
  const w = weather.value;
  const fetched = w?.fetchedAt ? new Date(w.fetchedAt) : null;
  const stale = !fetched || Date.now() - fetched.getTime() > 36 * 3600_000;

  return (
    <section class="view" id="view-piscine">
      <WaterCard status={status} />
      <TimeSummary />
      {groups.map(([l, list]) => <TaskGroup key={l} level={l} tasks={list} />)}
      <Alerts status={status} />
      <Equipment />
      <Forecast status={status} />
      {ok.length > 0 && (
        <details class="ok-tasks" id="ok-tasks">
          <summary>Rien à faire ({ok.length})</summary>
          <ul class="group">
            {ok.map((t) => (t.taskId
              ? (
                <li class="row" key={t.id} data-task={t.id}>
                  <button class="row-link" onClick={() => openRow(t)}>
                    <span class="row-main"><span class="row-title">{t.name}</span><span class="row-sub">{t.reason}</span></span>
                    <Disclosure />
                  </button>
                </li>
              )
              : (
                <li class="row static" key={t.id} data-task={t.id}>
                  <span class="row-main"><span class="row-title">{t.name}</span><span class="row-sub">{t.reason}</span></span>
                </li>
              )))}
          </ul>
        </details>
      )}
      <p class="footnote pad" id="weather-source">
        {fetched ? `Météo Open-Meteo, mise à jour le ${fetched.toLocaleString('fr-BE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. ` : "Pas encore de météo. "}
        {stale && <button class="link-btn" id="refresh-weather" onClick={() => void refreshWeather()}>Mettre à jour la météo</button>}
      </p>
    </section>
  );
}

// ---------- feuilles ----------

export function PoolTaskSheet() {
  const id = openPoolTaskId.value;
  const status = poolStatus.value;
  const task = status?.tasks.find((t) => t.id === id) ?? null;
  const [shown, setShown] = useState<PoolTask | null>(task);
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [minutes, setMinutes] = useState<number | null>(null);
  if (task && shown?.id !== task.id) { setShown(task); setWhen('today'); setMinutes(null); }

  return (
    <Sheet id="pool-sheet" open={!!id} labelledBy="pool-sheet-title" onClosed={(v) => {
      const t = shown;
      openPoolTaskId.value = null;
      if (v === 'done' && t) void completePoolTask(t, when === 'today' ? today.value : shiftDays(today.value, -1), minutes ?? undefined);
      setShown(null);
    }}>
      {(close, drag) => shown && (
        <form class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'cancel'); }}>
          <div class="sheet-head" {...drag}>
            <span class={`level-dot big ${shown.level}`} aria-hidden="true" />
            <div>
              <h2 id="pool-sheet-title" class="sheet-title">{shown.name}</h2>
              <p class="sheet-sub">{chipText(shown)}</p>
            </div>
          </div>
          <dl class="group facts">
            <div><dt>Pourquoi</dt><dd>{shown.reason}</dd></div>
            {shown.sets?.pump && <div><dt>Pompe ensuite</dt><dd>{PUMP_LABEL[shown.sets.pump]}</dd></div>}
            {shown.sets?.uv && <div><dt>Lampe UV ensuite</dt><dd>{UV_LABEL[shown.sets.uv]}</dd></div>}
          </dl>
          <fieldset class="when">
            <legend class="when-label">Fait quand ?</legend>
            <Segmented name="pool-when" label="Date" value={when} options={[{ value: 'today', label: "Aujourd'hui" }, { value: 'yesterday', label: 'Hier' }]} onChange={setWhen} />
          </fieldset>
          <DurationPicker value={minutes} onChange={setMinutes} quick={QUICK_DURATIONS} />
          <button type="submit" value="done" class="btn btn-primary btn-block" id="pool-done">Marquer comme fait</button>
          <button type="submit" value="cancel" class="btn btn-plain btn-block" formNoValidate>Fermer</button>
        </form>
      )}
    </Sheet>
  );
}

export function ReadingSheet() {
  const [value, setValue] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const parsed = Number(value.replace(',', '.'));
  const valid = value.trim() !== '' && Number.isFinite(parsed) && parsed >= -5 && parsed <= 45;
  return (
    <Sheet id="reading-sheet" open={readingOpen.value} labelledBy="reading-title" onClosed={(v) => {
      readingOpen.value = false;
      if (v === 'done' && valid) void recordReading(when === 'today' ? today.value : shiftDays(today.value, -1), Math.round(parsed * 10) / 10);
      setValue('');
      setWhen('today');
    }}>
      {(close, drag) => (
        <form class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'cancel'); }}>
          <h2 id="reading-title" class="sheet-title center" {...drag}>Relevé au thermomètre</h2>
          <label class="field-label" for="reading-value">Température de l'eau (°C)</label>
          <input id="reading-value" class="number-input" type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder="ex. 8,5"
            value={value} onInput={(e) => setValue(e.currentTarget.value)} />
          <Segmented name="reading-when" label="Date du relevé" value={when} options={[{ value: 'today', label: "Aujourd'hui" }, { value: 'yesterday', label: 'Hier' }]} onChange={setWhen} />
          <button type="submit" value="done" class="btn btn-primary btn-block" id="reading-save" disabled={!valid}>Enregistrer</button>
          <button type="submit" value="cancel" class="btn btn-plain btn-block" formNoValidate>Annuler</button>
        </form>
      )}
    </Sheet>
  );
}

export function EquipmentSheet() {
  const p = pool.value;
  const [pump, setPump] = useState<PumpMode>(p?.equipment.pump ?? '4h');
  const [uv, setUv] = useState<UvMode>(p?.equipment.uv ?? 'off');
  const [wasOpen, setWasOpen] = useState(false);
  if (equipmentOpen.value && !wasOpen && p) { setWasOpen(true); setPump(p.equipment.pump); setUv(p.equipment.uv); }
  return (
    <Sheet id="equipment-sheet" open={equipmentOpen.value} labelledBy="equipment-title" onClosed={(v) => {
      equipmentOpen.value = false;
      setWasOpen(false);
      if (v === 'done' && p && (pump !== p.equipment.pump || uv !== p.equipment.uv)) void setEquipment({ pump, uv });
    }}>
      {(close, drag) => (
        <form class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'cancel'); }}>
          <h2 id="equipment-title" class="sheet-title center" {...drag}>Équipement</h2>
          <p class="footnote pad">Corrige ici si tu as changé un réglage sans passer par une tâche.</p>
          <span class="when-label">Pompe</span>
          <Segmented name="pump" label="Pompe" value={pump} onChange={setPump}
            options={[{ value: 'off', label: 'Coupée' }, { value: '4h', label: '4 h/jour' }, { value: 'continuous', label: 'Continu' }]} />
          <span class="when-label">Lampe UV</span>
          <Segmented name="uv" label="Lampe UV" value={uv} onChange={setUv} options={[{ value: 'off', label: 'Coupée' }, { value: 'on', label: 'Allumée' }]} />
          <button type="submit" value="done" class="btn btn-primary btn-block" id="equipment-save">Enregistrer</button>
          <button type="submit" value="cancel" class="btn btn-plain btn-block" formNoValidate>Annuler</button>
        </form>
      )}
    </Sheet>
  );
}

/** Opération hors programme (taille des plantes, vidange…), avec le temps passé. */
export function OperationSheet() {
  const [label, setLabel] = useState('');
  const [when, setWhen] = useState<'today' | 'yesterday'>('today');
  const [minutes, setMinutes] = useState<number | null>(null);
  const known = [...new Set([...Object.values(POOL_OPERATION_LABELS).filter((l) => l !== 'Relevé de température' && l !== 'Mobilier de jardin'), 'Taille des plantes', ...(pool.value?.log ?? []).map((e) => e.label)])].slice(0, 12);
  const valid = label.trim().length > 0 && minutes !== null;
  return (
    <Sheet id="operation-sheet" open={operationOpen.value} labelledBy="operation-title" onClosed={(v) => {
      operationOpen.value = false;
      if (v === 'done' && valid) void addPoolOperation(label, when === 'today' ? today.value : shiftDays(today.value, -1), minutes!);
      setLabel(''); setWhen('today'); setMinutes(null);
    }}>
      {(close, drag) => (
        <form class="sheet-form" onSubmit={(e) => { e.preventDefault(); close(((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value || 'cancel'); }}>
          <h2 id="operation-title" class="sheet-title center" {...drag}>Noter une opération</h2>
          <label class="field-label" for="operation-label">Opération</label>
          <input id="operation-label" class="text-input" type="text" maxLength={80} enterKeyHint="done" autoComplete="off" placeholder="ex. Taille des plantes"
            value={label} onInput={(e) => setLabel(e.currentTarget.value)} />
          <div class="duration-chips suggestions" role="group" aria-label="Suggestions">
            {known.map((k) => <button type="button" key={k} class="dchip" aria-pressed={label === k} onClick={() => setLabel(k)}>{k}</button>)}
          </div>
          <Segmented name="operation-when" label="Date" value={when} options={[{ value: 'today', label: "Aujourd'hui" }, { value: 'yesterday', label: 'Hier' }]} onChange={setWhen} />
          <DurationPicker value={minutes} onChange={setMinutes} quick={QUICK_DURATIONS} optional={false} />
          <button type="submit" value="done" class="btn btn-primary btn-block" id="operation-save" disabled={!valid}>Enregistrer</button>
          <button type="submit" value="cancel" class="btn btn-plain btn-block" formNoValidate>Annuler</button>
        </form>
      )}
    </Sheet>
  );
}
