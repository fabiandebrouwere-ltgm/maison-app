import { describe, expect, it } from 'vitest';
import { DataError, parsePoolDoc, parseWeatherDoc } from '../../src/core/validate.ts';
import { openMeteoUrl, parseOpenMeteo, WeatherError } from '../../src/core/weather.ts';

describe('Open-Meteo', () => {
  it('URL : coordonnées arrondies (~1 km), passé et prévision', () => {
    const url = new URL(openMeteoUrl({ lat: 50.437812, lon: 3.974912 }));
    expect(url.searchParams.get('latitude')).toBe('50.44');
    expect(url.searchParams.get('longitude')).toBe('3.97');
    expect(url.searchParams.get('past_days')).toBe('30');
    expect(url.searchParams.get('daily')).toContain('shortwave_radiation_sum');
  });

  it('lit la réponse et ignore les jours incomplets', () => {
    const days = parseOpenMeteo({
      daily: {
        time: ['2026-11-28', '2026-11-29', '2026-11-30'],
        temperature_2m_max: [8.1, 6.2, null],
        temperature_2m_min: [2.3, -1.4, 0],
        temperature_2m_mean: [5, null, 1],
        shortwave_radiation_sum: [2.1, 3.4, 1],
        wind_gusts_10m_max: [35, 72, 20],
      },
    });
    expect(days).toEqual([
      { date: '2026-11-28', tMax: 8.1, tMin: 2.3, tMean: 5, radiation: 2.1, gustMax: 35 },
      { date: '2026-11-29', tMax: 6.2, tMin: -1.4, tMean: 2.4, radiation: 3.4, gustMax: 72 },
    ]);
  });

  it('réponse inattendue : erreur claire', () => {
    expect(() => parseOpenMeteo({ error: true, reason: 'x' })).toThrow(WeatherError);
  });
});

describe('validation piscine', () => {
  const base = { location: { lat: 50.44, lon: 3.97 }, equipment: { pump: '4h', uv: 'off' } };

  it('complète les réglages par défaut et accepte un seuil personnalisé', () => {
    const p = parsePoolDoc({ ...base, settings: { uvOnFromC: 13 } })!;
    expect(p.settings.uvOnFromC).toBe(13);
    expect(p.settings.pumpContinuousFromC).toBe(12);
    expect(p.readings).toEqual([]);
  });

  it('refuse un mode de pompe inconnu ou un relevé absurde', () => {
    expect(() => parsePoolDoc({ ...base, equipment: { pump: 'turbo', uv: 'off' } })).toThrow(DataError);
    expect(() => parsePoolDoc({ ...base, readings: [{ date: '2026-11-28', waterC: 80 }] })).toThrow(/relevé n° 1/);
  });

  it('fichier absent : null ; météo : jours invalides écartés', () => {
    expect(parsePoolDoc(null)).toBeNull();
    const w = parseWeatherDoc({ fetchedAt: 'x', days: [{ date: '2026-11-28', tMin: 1, tMax: 5, tMean: 3, radiation: 2, gustMax: 30 }, { date: 'bad' }] })!;
    expect(w.days).toHaveLength(1);
  });
});
