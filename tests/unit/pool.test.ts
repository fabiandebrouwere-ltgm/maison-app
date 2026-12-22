import { describe, expect, it } from 'vitest';
import { shiftDays } from '../../src/core/dates.ts';
import { addReading, DEFAULT_MODEL, DEFAULT_SETTINGS, estimateWater, evaluatePool, markPoolTaskDone, mergeWeather, thresholdLevel, type WaterPoint } from '../../src/core/pool.ts';
import type { PoolDoc, WeatherDay, WeatherDoc } from '../../src/core/types.ts';

const TODAY = '2026-11-28';

/** Météo synthétique : 30 jours de passé + 8 de prévision, surcharges par décalage de jour. */
function weather(base: Partial<WeatherDay>, overrides: Record<number, Partial<WeatherDay>> = {}, today = TODAY): WeatherDoc {
  const days: WeatherDay[] = [];
  for (let i = -30; i <= 7; i++) {
    days.push({ date: shiftDays(today, i), tMin: 2, tMax: 8, tMean: 5, radiation: 2, gustMax: 30, ...base, ...(overrides[i] ?? {}) });
  }
  return { fetchedAt: '2026-11-28T07:00:00Z', days };
}

const pool = (over: Partial<PoolDoc> = {}): PoolDoc => ({
  version: 1,
  location: { lat: 50.44, lon: 3.97 },
  settings: { ...DEFAULT_SETTINGS },
  model: { ...DEFAULT_MODEL },
  equipment: { pump: '4h', uv: 'off' },
  readings: [],
  done: {},
  log: [],
  ...over,
});

const series = (temps: number[], today = TODAY, offset = -(temps.length - 1)): WaterPoint[] =>
  temps.map((t, i) => ({ date: shiftDays(today, offset + i), waterC: t, measured: false, forecast: offset + i > 0 }));

const task = (status: ReturnType<typeof evaluatePool>, id: string) => status.tasks.find((t) => t.id === id)!;

describe("température de l'eau", () => {
  it("converge vers l'air moyen (+ soleil) et ne descend pas sous 0 °C", () => {
    const e = estimateWater(weather({ tMean: 10, radiation: 0 }).days, [], DEFAULT_MODEL, TODAY);
    expect(e.today).toBeCloseTo(10, 0);
    const cold = estimateWater(weather({ tMean: -8, radiation: 0 }).days, [], DEFAULT_MODEL, TODAY);
    expect(cold.today).toBe(0);
    expect(e.confidence).toBe('rough');
  });

  it('un relevé remplace l\'estimation du jour', () => {
    const e = estimateWater(weather({ tMean: 5 }).days, [{ date: TODAY, waterC: 9.4 }], DEFAULT_MODEL, TODAY);
    expect(e.today).toBe(9.4);
    expect(e.confidence).toBe('measured');
    expect(e.series.find((p) => p.date === TODAY)?.measured).toBe(true);
  });

  it('des relevés plus chauds que le modèle font monter les prévisions (correction apprise)', () => {
    const w = weather({ tMean: 8, radiation: 0 });
    const plain = estimateWater(w.days, [], DEFAULT_MODEL, TODAY);
    const readings = [-21, -14, -7].map((i) => ({ date: shiftDays(TODAY, i), waterC: 12 }));
    const calibrated = estimateWater(w.days, readings, DEFAULT_MODEL, TODAY);
    expect(calibrated.bias).toBeGreaterThan(1);
    const in7 = (e: typeof plain) => e.series.find((p) => p.date === shiftDays(TODAY, 7))!.waterC;
    expect(in7(calibrated)).toBeGreaterThan(in7(plain) + 1);
    expect(calibrated.confidence).toBe('calibrated');
  });
});

describe('progression vers un seuil (12 °C)', () => {
  it('montée', () => {
    expect(thresholdLevel(series([9, 9.5, 10]), TODAY, 12, 'up', 1)).toEqual({ level: 'ok' });
    expect(thresholdLevel(series([10, 10.8, 11.2]), TODAY, 12, 'up', 1)).toEqual({ level: 'possible' });
    expect(thresholdLevel(series([10, 10.5, 11, 11.6, 12.2], TODAY, -2), TODAY, 12, 'up', 1)).toMatchObject({ level: 'soon', inDays: 2 });
    expect(thresholdLevel(series([10, 10.2, 10.4, 10.8, 11, 11.3, 11.6, 12.1], TODAY, -1), TODAY, 12, 'up', 1)).toMatchObject({ level: 'possible' });
    expect(thresholdLevel(series([11.5, 12.3]), TODAY, 12, 'up', 1)).toEqual({ level: 'soon', inDays: 0 });
    expect(thresholdLevel(series([12.1, 12.3]), TODAY, 12, 'up', 1)).toEqual({ level: 'urgent' });
    expect(thresholdLevel(series([13, 14.2]), TODAY, 12, 'up', 1)).toEqual({ level: 'urgent' });
  });

  it('descente', () => {
    expect(thresholdLevel(series([14, 13.5]), TODAY, 12, 'down', 1)).toEqual({ level: 'ok' });
    expect(thresholdLevel(series([12.5, 11.6]), TODAY, 12, 'down', 1)).toEqual({ level: 'soon', inDays: 0 });
    expect(thresholdLevel(series([11.8, 11.5]), TODAY, 12, 'down', 1)).toEqual({ level: 'urgent' });
  });
});

describe("programme d'entretien", () => {
  it('fin novembre, pompe 4 h et UV coupé : rien à changer, hors saison', () => {
    const s = evaluatePool(pool(), weather({}), TODAY);
    expect(task(s, 'pompe')).toMatchObject({ level: 'ok', name: 'Pompe 4 h/jour' });
    expect(task(s, 'uv')).toMatchObject({ level: 'ok', name: 'Lampe UV coupée' });
    expect(task(s, 'aspirateur').level).toBe('ok');
    expect(task(s, 'aspirateur').reason).toMatch(/Hors saison/);
    expect(task(s, 'filtre-saison').level).toBe('ok');
    expect(task(s, 'algues').level).toBe('ok');
    expect(task(s, 'releve')).toMatchObject({ level: 'soon' }); // aucun relevé
    expect(task(s, 'prefiltre').level).toBe('possible'); // jamais enregistré : pas d'alarme
  });

  it('gel cette nuit : couper la pompe au plus vite (et l\'UV s\'il est allumé)', () => {
    const s = evaluatePool(pool({ equipment: { pump: '4h', uv: 'on' } }), weather({}, { 1: { tMin: -3 } }), TODAY);
    expect(task(s, 'pompe')).toMatchObject({ level: 'urgent', name: 'Couper la pompe et la lampe UV', sets: { pump: 'off', uv: 'off' } });
    expect(task(s, 'pompe').reason).toBe('Gel prévu cette nuit (-3 °C).');
    expect(s.alerts.map((a) => a.kind)).toContain('frost');
  });

  it('gel dans 3 nuits : à faire d\'ici 2 jours', () => {
    const s = evaluatePool(pool(), weather({}, { 3: { tMin: -1 } }), TODAY);
    expect(task(s, 'pompe')).toMatchObject({ level: 'soon', inDays: 2 });
  });

  it('pompe coupée : la relancer quand le gel est fini, la laisser sinon', () => {
    const off = pool({ equipment: { pump: 'off', uv: 'off' } });
    expect(task(evaluatePool(off, weather({}), TODAY), 'pompe')).toMatchObject({ level: 'soon', name: 'Relancer la pompe (4 h/jour)', sets: { pump: '4h' } });
    expect(task(evaluatePool(off, weather({}, { 2: { tMin: -2 } }), TODAY), 'pompe').level).toBe('ok');
    // Gel dans 3 jours : relancer maintenant ferait aussitôt conseiller de couper.
    expect(task(evaluatePool(off, weather({}, { 3: { tMin: -2 } }), TODAY), 'pompe').level).toBe('ok');
  });

  it("printemps : l'eau va passer 12 °C → pompe en continu, UV, filtre", () => {
    const readings = [{ date: shiftDays(TODAY, -1), waterC: 10.5 }, { date: TODAY, waterC: 11.2 }];
    const spring = weather({ tMean: 11, radiation: 12, tMin: 6, tMax: 16 }, Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => [i, { tMean: 15, radiation: 18, tMax: 21 }])));
    const s = evaluatePool(pool({ readings }), spring, TODAY);
    expect(task(s, 'pompe')).toMatchObject({ name: 'Passer la pompe en continu (80 %)', level: 'soon', sets: { pump: 'continuous' } });
    expect(task(s, 'uv')).toMatchObject({ name: 'Rallumer la lampe UV', level: 'soon', sets: { uv: 'on' } });
    expect(['soon', 'possible']).toContain(task(s, 'filtre-saison').level);
    expect(task(s, 'pompe').inDays).toBeGreaterThanOrEqual(1);
  });

  it('été : algues au plus vite, aspirateur en retard, brossage', () => {
    const p = pool({ equipment: { pump: 'continuous', uv: 'on' }, readings: [{ date: TODAY, waterC: 25 }], done: { aspirateur: shiftDays(TODAY, -8), brossage: shiftDays(TODAY, -15), 'filtre-saison': '2026-04-02' } });
    const s = evaluatePool(p, weather({ tMean: 23, radiation: 24, tMin: 16, tMax: 29 }), TODAY);
    expect(task(s, 'algues')).toMatchObject({ level: 'urgent', name: 'Traiter les algues (Oxypond)' });
    expect(task(s, 'aspirateur')).toMatchObject({ level: 'soon', inDays: 0 });
    expect(task(s, 'brossage').level).toBe('soon');
    expect(task(s, 'filtre-saison').level).toBe('ok');
    expect(s.tasks[0]!.level).toBe('urgent'); // trié par urgence
  });

  it('canicule annoncée dans 2 jours : surveiller les algues', () => {
    const p = pool({ equipment: { pump: 'continuous', uv: 'on' }, readings: [{ date: TODAY, waterC: 21 }] });
    const s = evaluatePool(p, weather({ tMean: 19, radiation: 18, tMax: 25 }, { 2: { tMax: 33 } }), TODAY);
    expect(task(s, 'algues')).toMatchObject({ level: 'soon', inDays: 2 });
    expect(task(s, 'algues').reason).toMatch(/Canicule prévue/);
  });

  it('vent fort demain : mobilier de jardin au plus vite', () => {
    const s = evaluatePool(pool(), weather({}, { 1: { gustMax: 82 } }), TODAY);
    expect(task(s, 'mobilier')).toMatchObject({ level: 'urgent' });
    expect(s.alerts.find((a) => a.kind === 'wind')!.text).toBe('Vent fort demain : rafales à 82 km/h');
  });

  it('mobilier rangé : plus rien à faire pour ce coup de vent, mais bien pour le suivant', () => {
    const wind = weather({}, { [-20]: { gustMax: 80 }, 1: { gustMax: 82 }, 2: { gustMax: 70 } });
    const level = (done: string, today = TODAY) => task(evaluatePool(pool({ done: { mobilier: done } }), wind, today), 'mobilier').level;
    expect(level(TODAY)).toBe('ok');
    expect(level(shiftDays(TODAY, -2))).toBe('ok'); // rangé dès l'annonce
    expect(level(shiftDays(TODAY, -2), shiftDays(TODAY, 2))).toBe('ok'); // deuxième jour du même épisode
    expect(level(shiftDays(TODAY, -20))).toBe('urgent'); // épisode précédent
  });

  it('sans météo : pas de plantage', () => {
    const s = evaluatePool(pool(), null, TODAY);
    expect(s.water.today).toBeNull();
    expect(task(s, 'releve').level).toBe('soon');
  });
});

describe('actions', () => {
  it('« fait » enregistre la date et change le mode', () => {
    const p = markPoolTaskDone(pool(), { id: 'pompe', sets: { pump: 'off', uv: 'off' } }, TODAY);
    expect(p.equipment).toEqual({ pump: 'off', uv: 'off' });
    expect(p.done.pompe).toBe(TODAY);
  });

  it('un seul relevé par jour, triés', () => {
    let p = addReading(pool(), { date: TODAY, waterC: 8 });
    p = addReading(p, { date: shiftDays(TODAY, -3), waterC: 7 });
    p = addReading(p, { date: TODAY, waterC: 8.5 });
    expect(p.readings).toEqual([{ date: shiftDays(TODAY, -3), waterC: 7 }, { date: TODAY, waterC: 8.5 }]);
    expect(p.done.releve).toBe(TODAY);
  });

  it('historique météo : la nouvelle prévision remplace, 60 jours de passé gardés', () => {
    const old = weather({ tMean: 1 }, {}, shiftDays(TODAY, -40));
    const merged = mergeWeather(old, weather({ tMean: 9 }).days, 'x', TODAY);
    expect(merged.days[0]!.date).toBe(shiftDays(TODAY, -60));
    expect(merged.days.find((d) => d.date === TODAY)!.tMean).toBe(9);
    expect(merged.days.at(-1)!.date).toBe(shiftDays(TODAY, 7));
  });
});
