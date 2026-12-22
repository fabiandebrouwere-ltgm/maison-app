// Piscine naturelle : estimation de la température de l'eau et programme d'entretien.
// Fonctions pures, partagées par l'app (affichage) et le script de rappels (notifications).
import { daysBetween, formatFr, shiftDays } from './dates.ts';
import type { ISODate, PoolDoc, PoolModel, PoolReading, PoolSettings, PumpMode, UvMode, WeatherDay, WeatherDoc } from './types.ts';

export const DEFAULT_SETTINGS: PoolSettings = {
  frostC: 0,
  pumpContinuousFromC: 12,
  uvOnFromC: 12,
  seasonFromC: 12,
  filterCleanFromC: 12,
  algaeWatchFromC: 20,
  algaeTreatFromC: 24,
  brushFromC: 18,
  heatAirC: 30,
  windGustKmh: 60,
};

// Bassin de 15 m³ : l'eau rattrape environ un cinquième de l'écart avec l'air chaque jour.
export const DEFAULT_MODEL: PoolModel = { k: 0.22, solarGain: 0.25 };

// ---------- température de l'eau ----------

export type Confidence = 'measured' | 'calibrated' | 'rough';

export interface WaterPoint {
  date: ISODate;
  waterC: number;
  /** Relevé au thermomètre ce jour-là. */
  measured: boolean;
  /** Jour de prévision (après aujourd'hui). */
  forecast: boolean;
}

export interface WaterEstimate {
  series: WaterPoint[];
  /** Estimation pour aujourd'hui. */
  today: number | null;
  /** Correction apprise des relevés (°C ajoutés à l'équilibre). */
  bias: number;
  confidence: Confidence;
  lastReading: PoolReading | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Modèle du premier ordre : chaque jour, l'eau se rapproche d'une température d'équilibre
 * (air moyen + gain solaire + correction apprise). Un relevé remplace l'estimation du jour et
 * ajuste la correction pour les jours suivants.
 */
export function estimateWater(days: WeatherDay[], readings: PoolReading[], model: PoolModel, today: ISODate): WaterEstimate {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(readings.map((r) => [r.date, r.waterC]));
  const lastReading = [...readings].filter((r) => r.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  if (!sorted.length) return { series: [], today: lastReading?.waterC ?? null, bias: 0, confidence: lastReading ? 'calibrated' : 'rough', lastReading };

  const first = sorted.slice(0, 5);
  let water = first.reduce((s, d) => s + d.tMean, 0) / first.length;
  let bias = 0;
  let readingsUsed = 0;
  const series: WaterPoint[] = [];

  for (const d of sorted) {
    const equilibrium = d.tMean + model.solarGain * d.radiation + bias;
    water = Math.max(0, water + model.k * (equilibrium - water));
    const measured = byDate.get(d.date);
    if (measured !== undefined && d.date <= today) {
      // Le modèle se trompait de (relevé − estimation) : on corrige l'équilibre de la moitié de l'écart.
      if (readingsUsed > 0) bias = Math.max(-6, Math.min(6, bias + 0.5 * (measured - water)));
      water = measured;
      readingsUsed++;
    }
    series.push({ date: d.date, waterC: round1(water), measured: measured !== undefined && d.date <= today, forecast: d.date > today });
  }

  const todayPoint = series.find((p) => p.date === today) ?? series.filter((p) => p.date <= today).at(-1);
  const sinceReading = lastReading ? daysBetween(lastReading.date, today) : Infinity;
  const confidence: Confidence = sinceReading <= 1 ? 'measured' : sinceReading <= 21 ? 'calibrated' : 'rough';
  return { series, today: todayPoint?.waterC ?? null, bias: round1(bias), confidence, lastReading };
}

// ---------- programme d'entretien ----------

export type Level = 'urgent' | 'soon' | 'possible' | 'ok';
export const LEVEL_RANK: Record<Level, number> = { ok: 0, possible: 1, soon: 2, urgent: 3 };
export const LEVEL_LABEL: Record<Level, string> = { urgent: 'Au plus vite', soon: 'À faire bientôt', possible: 'Possible', ok: 'Rien à faire' };

export interface PoolTask {
  id: string;
  name: string;
  level: Level;
  /** Pour « soon » : nombre de jours pour le faire (0 = aujourd'hui). */
  inDays?: number;
  reason: string;
  /** Effet de « Fait » sur l'équipement (changement de mode). */
  sets?: Partial<PoolDoc['equipment']>;
}

export interface WeatherAlert {
  kind: 'frost' | 'heat' | 'wind';
  date: ISODate;
  text: string;
}

export interface PoolStatus {
  water: WaterEstimate;
  tasks: PoolTask[];
  alerts: WeatherAlert[];
  /** Prévisions à partir d'aujourd'hui. */
  forecast: Array<WeatherDay & { waterC: number | null }>;
}

const fmtC = (n: number) => `${new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 }).format(n)} °C`;
const dayName = (iso: ISODate, today: ISODate) => {
  const d = daysBetween(today, iso);
  if (d === 0) return "aujourd'hui";
  if (d === 1) return 'demain';
  return formatFr(iso, { weekday: 'long' });
};
const nightName = (iso: ISODate, today: ISODate) => (daysBetween(today, iso) === 1 ? 'cette nuit' : `la nuit de ${formatFr(shiftDays(iso, -1), { weekday: 'long' })}`);

/**
 * Progression vers un seuil.
 *   up   : la tâche devient nécessaire quand l'eau MONTE au-dessus du seuil ;
 *   down : quand elle DESCEND en dessous.
 * Au plus vite : seuil franchi nettement (2 °C) ou depuis 2 jours ; bientôt : franchi aujourd'hui
 * ou prévu dans les 3 jours ; possible : prévu dans la semaine ou à moins de `margin` °C.
 */
export function thresholdLevel(
  water: WaterPoint[], today: ISODate, threshold: number, dir: 'up' | 'down', margin = 2,
): { level: Level; inDays?: number; crossing?: ISODate } {
  const beyond = (t: number) => (dir === 'up' ? t >= threshold : t < threshold);
  const past = water.filter((p) => p.date <= today);
  const now = past.at(-1);
  if (!now) return { level: 'ok' };
  const yesterday = past.at(-2);
  if (beyond(now.waterC)) {
    const clear = dir === 'up' ? now.waterC >= threshold + 2 : now.waterC < threshold - 2;
    if (clear || (yesterday && beyond(yesterday.waterC))) return { level: 'urgent' };
    return { level: 'soon', inDays: 0 };
  }
  const next = water.find((p) => p.date > today && beyond(p.waterC));
  if (next) {
    const n = daysBetween(today, next.date);
    if (n <= 3) return { level: 'soon', inDays: n, crossing: next.date };
    if (n <= 7) return { level: 'possible', crossing: next.date };
  }
  const near = dir === 'up' ? now.waterC >= threshold - margin : now.waterC < threshold + margin;
  return near ? { level: 'possible' } : { level: 'ok' };
}

/** Tâche récurrente : à faire tous les `interval` jours. */
function recurring(lastDone: ISODate | undefined, today: ISODate, interval: number): { level: Level; inDays?: number; since: number } {
  const since = lastDone ? daysBetween(lastDone, today) : Infinity;
  // Jamais enregistré : on ne crie pas, on invite à le noter au prochain passage.
  if (since === Infinity) return { level: 'possible', since };
  if (since >= Math.ceil(interval * 1.5)) return { level: 'urgent', since };
  if (since >= interval) return { level: 'soon', inDays: 0, since };
  if (since >= Math.floor(interval * 0.7)) return { level: 'possible', since };
  return { level: 'ok', since };
}

const ago = (since: number) => (since === Infinity ? 'jamais enregistré' : since === 0 ? "fait aujourd'hui" : since === 1 ? 'fait hier' : `fait il y a ${since} jours`);

export const PUMP_LABEL: Record<PumpMode, string> = { off: 'coupée', '4h': '4 h/jour', continuous: 'en continu (80 %)' };
export const UV_LABEL: Record<UvMode, string> = { on: 'allumée', off: 'coupée' };

/** Même horizon pour couper et pour relancer la pompe : sinon l'app conseille de la relancer puis aussitôt de la couper. */
const FROST_HORIZON_DAYS = 3;
/** Le mobilier est à ranger jusqu'à 3 jours avant le vent fort. */
const WIND_HORIZON_DAYS = 3;

/**
 * Mobilier déjà rangé pour ce coup de vent ? Des jours de vent fort séparés de 3 jours au plus forment un seul épisode :
 * un « Fait » noté dès l'annonce de l'épisode vaut jusqu'à sa fin.
 */
function furnitureSecured(done: ISODate | undefined, windDate: ISODate, days: WeatherDay[], gustKmh: number, today: ISODate): boolean {
  if (!done || done > today) return false;
  let start = windDate;
  const earlier = days.filter((d) => d.gustMax >= gustKmh && d.date < windDate).map((d) => d.date).sort().reverse();
  for (const d of earlier) {
    if (daysBetween(d, start) > WIND_HORIZON_DAYS) break;
    start = d;
  }
  return done >= shiftDays(start, -WIND_HORIZON_DAYS);
}

export function evaluatePool(pool: PoolDoc, weather: WeatherDoc | null, today: ISODate): PoolStatus {
  const s = pool.settings;
  const days = weather?.days ?? [];
  const water = estimateWater(days, pool.readings, pool.model, today);
  const w = water.today;
  const tasks: PoolTask[] = [];
  const upcoming = days.filter((d) => d.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const waterOn = new Map(water.series.map((p) => [p.date, p.waterC]));
  const { pump, uv } = pool.equipment;

  // --- Gel : couper la pompe (et la lampe UV) / la relancer ---
  const frostNight = upcoming.find((d) => d.date > today && daysBetween(today, d.date) <= FROST_HORIZON_DAYS && d.tMin <= s.frostC);
  const runMode: PumpMode = w !== null && w >= s.pumpContinuousFromC ? 'continuous' : '4h';
  if (frostNight && pump !== 'off') {
    const n = daysBetween(today, frostNight.date);
    tasks.push({
      id: 'pompe',
      name: uv === 'on' ? 'Couper la pompe et la lampe UV' : 'Couper la pompe',
      level: n === 1 ? 'urgent' : 'soon',
      ...(n === 1 ? {} : { inDays: n - 1 }),
      reason: `Gel prévu ${nightName(frostNight.date, today)} (${fmtC(frostNight.tMin)}).`,
      sets: { pump: 'off', uv: 'off' },
    });
  } else if (pump === 'off') {
    const frostSoon = upcoming.some((d) => d.date > today && daysBetween(today, d.date) <= FROST_HORIZON_DAYS && d.tMin <= s.frostC);
    tasks.push(frostSoon
      ? { id: 'pompe', name: 'Pompe coupée', level: 'ok', reason: 'Du gel est encore prévu : laisse-la coupée.' }
      : { id: 'pompe', name: `Relancer la pompe (${PUMP_LABEL[runMode]})`, level: 'soon', inDays: 1, reason: `Pas de gel prévu dans les ${FROST_HORIZON_DAYS} prochains jours.`, sets: { pump: runMode } });
  } else if (w !== null) {
    // --- 4 h/jour ↔ en continu, selon l'eau ---
    const target: PumpMode = pump === '4h' ? 'continuous' : '4h';
    const t = thresholdLevel(water.series, today, s.pumpContinuousFromC, target === 'continuous' ? 'up' : 'down', 1);
    const name = target === 'continuous' ? 'Passer la pompe en continu (80 %)' : 'Passer la pompe à 4 h/jour';
    tasks.push(t.level === 'ok'
      ? { id: 'pompe', name: `Pompe ${PUMP_LABEL[pump]}`, level: 'ok', reason: `Bon réglage pour une eau à ${fmtC(w)}.` }
      : { id: 'pompe', name, level: t.level, ...(t.inDays !== undefined ? { inDays: t.inDays } : {}), reason: thresholdReason(w, s.pumpContinuousFromC, t.crossing, today, target === 'continuous' ? 'up' : 'down'), sets: { pump: target } });
  }

  // --- Lampe UV : coupée sous le seuil ---
  if (pump !== 'off' && !frostNight && w !== null) {
    const target: UvMode = uv === 'on' ? 'off' : 'on';
    const dir = target === 'on' ? 'up' : 'down';
    const t = thresholdLevel(water.series, today, s.uvOnFromC, dir, 1);
    tasks.push(t.level === 'ok'
      ? { id: 'uv', name: `Lampe UV ${UV_LABEL[uv]}`, level: 'ok', reason: uv === 'on' ? `Eau au-dessus de ${fmtC(s.uvOnFromC)}.` : `Eau sous ${fmtC(s.uvOnFromC)}.` }
      : { id: 'uv', name: target === 'on' ? 'Rallumer la lampe UV' : 'Couper la lampe UV', level: t.level, ...(t.inDays !== undefined ? { inDays: t.inDays } : {}), reason: thresholdReason(w, s.uvOnFromC, t.crossing, today, dir), sets: { uv: target } });
  }

  const inSeason = w !== null && w >= s.seasonFromC;

  // --- Nettoyage complet du filtre, une fois avant la saison ---
  const filterDone = pool.done['filtre-saison'];
  const year = today.slice(0, 4);
  if (filterDone && filterDone.slice(0, 4) === year && filterDone >= `${year}-02-01`) {
    tasks.push({ id: 'filtre-saison', name: 'Nettoyage complet du filtre', level: 'ok', reason: `Fait le ${formatFr(filterDone, { day: 'numeric', month: 'long' })}.` });
  } else if (w !== null) {
    const t = thresholdLevel(water.series, today, s.filterCleanFromC, 'up', 4);
    tasks.push({ id: 'filtre-saison', name: 'Nettoyage complet du filtre (avant saison)', level: t.level, ...(t.inDays !== undefined ? { inDays: t.inDays } : {}), reason: t.level === 'ok' ? 'Hors saison.' : thresholdReason(w, s.filterCleanFromC, t.crossing, today, 'up') });
  }

  // --- Aspirateur : chaque semaine en saison ---
  {
    const r = recurring(pool.done.aspirateur, today, 7);
    tasks.push(inSeason
      ? { id: 'aspirateur', name: "Passer l'aspirateur", level: r.level, ...(r.inDays !== undefined ? { inDays: r.inDays } : {}), reason: `Chaque semaine en saison, ${ago(r.since)}.` }
      : { id: 'aspirateur', name: "Passer l'aspirateur", level: 'ok', reason: `Hors saison (reprend au-dessus de ${fmtC(s.seasonFromC)}).` });
  }

  // --- Préfiltre : toutes les 2 semaines en saison, tous les mois hors saison ---
  {
    const interval = inSeason ? 14 : 30;
    const r = recurring(pool.done.prefiltre, today, interval);
    tasks.push({ id: 'prefiltre', name: 'Nettoyer le préfiltre', level: r.level, ...(r.inDays !== undefined ? { inDays: r.inDays } : {}), reason: `${inSeason ? 'Toutes les 2 semaines en saison' : 'Tous les mois hors saison'}, ${ago(r.since)}.` });
  }

  // --- Algues : surveillance, traitement quand l'eau chauffe ---
  if (w !== null) {
    const treated = pool.done.algues ? daysBetween(pool.done.algues, today) < 7 : false;
    const heat = upcoming.find((d) => d.tMax >= s.heatAirC);
    const hotWater = water.series.find((p) => p.date > today && p.waterC >= s.algaeTreatFromC);
    let t: PoolTask;
    if (treated) t = { id: 'algues', name: 'Algues', level: 'ok', reason: 'Traitement fait il y a moins d\'une semaine.' };
    else if (w >= s.algaeTreatFromC) t = { id: 'algues', name: 'Traiter les algues (Oxypond)', level: 'urgent', reason: `Eau à ${fmtC(w)} : risque d'algues élevé.` };
    else if (hotWater || heat) {
      const when = hotWater?.date ?? heat!.date;
      const n = daysBetween(today, when);
      t = { id: 'algues', name: 'Surveiller les algues, prévoir l\'Oxypond', level: n <= 3 ? 'soon' : 'possible', ...(n <= 3 ? { inDays: n } : {}), reason: heat ? `Canicule prévue ${dayName(heat.date, today)} (${fmtC(heat.tMax)}).` : `Eau prévue à ${fmtC(hotWater!.waterC)} ${dayName(when, today)}.` };
    } else if (w >= s.algaeWatchFromC) t = { id: 'algues', name: 'Surveiller les algues', level: 'possible', reason: `Eau à ${fmtC(w)}.` };
    else t = { id: 'algues', name: 'Algues', level: 'ok', reason: `Eau trop froide pour les algues (${fmtC(w)}).` };
    tasks.push(t);
  }

  // --- Brossage du mur sud : toutes les 2 semaines quand l'eau est chaude ---
  if (w !== null) {
    const r = recurring(pool.done.brossage, today, 14);
    tasks.push(w >= s.brushFromC
      ? { id: 'brossage', name: 'Brosser le mur sud', level: r.level, ...(r.inDays !== undefined ? { inDays: r.inDays } : {}), reason: `Algues filamenteuses, toutes les 2 semaines au-dessus de ${fmtC(s.brushFromC)} ; ${ago(r.since)}.` }
      : { id: 'brossage', name: 'Brosser le mur sud', level: 'ok', reason: `Pas nécessaire sous ${fmtC(s.brushFromC)}.` });
  }

  // --- Relevé au thermomètre : cale l'estimation ---
  {
    const since = water.lastReading ? daysBetween(water.lastReading.date, today) : Infinity;
    const nearThreshold = w !== null && [s.pumpContinuousFromC, s.uvOnFromC, s.seasonFromC].some((thr) => Math.abs(w - thr) <= 3);
    const interval = nearThreshold ? 7 : 21;
    const level: Level = since === Infinity ? 'soon' : since >= interval ? 'soon' : since >= interval - 2 ? 'possible' : 'ok';
    tasks.push({
      id: 'releve',
      name: 'Relever la température de l\'eau',
      level,
      ...(level === 'soon' ? { inDays: 1 } : {}),
      reason: since === Infinity
        ? "Premier relevé : il cale l'estimation."
        : nearThreshold ? `Eau proche d'un seuil : un relevé par semaine (${ago(since).replace('fait', 'dernier')}).` : `Toutes les 3 semaines (${ago(since).replace('fait', 'dernier')}).`,
    });
  }

  // --- Alertes météo des 7 prochains jours ---
  const alerts: WeatherAlert[] = [];
  for (const d of upcoming.slice(0, 8)) {
    if (d.date > today && d.tMin <= s.frostC) alerts.push({ kind: 'frost', date: d.date, text: `Gel ${nightName(d.date, today)} : ${fmtC(d.tMin)}` });
    if (d.tMax >= s.heatAirC) alerts.push({ kind: 'heat', date: d.date, text: `Canicule ${dayName(d.date, today)} : ${fmtC(d.tMax)}` });
    if (d.gustMax >= s.windGustKmh) alerts.push({ kind: 'wind', date: d.date, text: `Vent fort ${dayName(d.date, today)} : rafales à ${Math.round(d.gustMax)} km/h` });
  }
  const wind = alerts.find((a) => a.kind === 'wind' && daysBetween(today, a.date) <= WIND_HORIZON_DAYS);
  if (wind) {
    const n = daysBetween(today, wind.date);
    const secured = furnitureSecured(pool.done.mobilier, wind.date, days, s.windGustKmh, today);
    tasks.push(secured
      ? { id: 'mobilier', name: 'Mobilier de jardin rangé', level: 'ok', reason: `Fait le ${formatFr(pool.done.mobilier!, { day: 'numeric', month: 'long' })}. ${wind.text}.` }
      : { id: 'mobilier', name: 'Attacher ou rentrer le mobilier de jardin', level: n <= 1 ? 'urgent' : 'soon', ...(n <= 1 ? {} : { inDays: n - 1 }), reason: `${wind.text}.` });
  }

  tasks.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || (a.inDays ?? 9) - (b.inDays ?? 9));
  const forecast = upcoming.slice(0, 8).map((d) => ({ ...d, waterC: waterOn.get(d.date) ?? null }));
  return { water, tasks, alerts, forecast };
}

function thresholdReason(w: number, thr: number, crossing: ISODate | undefined, today: ISODate, dir: 'up' | 'down'): string {
  const word = dir === 'up' ? 'au-dessus de' : 'sous';
  if (crossing) return `Eau à ${fmtC(w)}, prévue ${word} ${fmtC(thr)} ${dayName(crossing, today)}.`;
  const beyond = dir === 'up' ? w >= thr : w < thr;
  return beyond ? `Eau à ${fmtC(w)}, ${word} ${fmtC(thr)}.` : `Eau à ${fmtC(w)}, proche de ${fmtC(thr)}.`;
}

/** Applique « fait » : date de réalisation + éventuel changement de mode de l'équipement. */
export function markPoolTaskDone(pool: PoolDoc, task: Pick<PoolTask, 'id' | 'sets'>, date: ISODate): PoolDoc {
  return {
    ...pool,
    done: { ...pool.done, [task.id]: date },
    equipment: { ...pool.equipment, ...(task.sets ?? {}) },
  };
}

/** Ajoute ou remplace le relevé d'un jour (un seul relevé par jour). */
export function addReading(pool: PoolDoc, reading: PoolReading): PoolDoc {
  const readings = [...pool.readings.filter((r) => r.date !== reading.date), reading].sort((a, b) => a.date.localeCompare(b.date));
  return { ...pool, readings, done: { ...pool.done, releve: reading.date } };
}

/** Fusionne une nouvelle prévision dans l'historique météo (garde 60 jours de passé). */
export function mergeWeather(previous: WeatherDoc | null, fresh: WeatherDay[], fetchedAt: string, today: ISODate): WeatherDoc {
  const byDate = new Map((previous?.days ?? []).map((d) => [d.date, d]));
  for (const d of fresh) byDate.set(d.date, d);
  const keepFrom = shiftDays(today, -60);
  return { fetchedAt, days: [...byDate.values()].filter((d) => d.date >= keepFrom).sort((a, b) => a.date.localeCompare(b.date)) };
}
