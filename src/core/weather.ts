// Service météo Open-Meteo (gratuit, sans clé pour un usage non commercial).
import type { WeatherDay } from './types.ts';

const DAILY = ['temperature_2m_max', 'temperature_2m_min', 'temperature_2m_mean', 'shortwave_radiation_sum', 'wind_gusts_10m_max'] as const;

/** URL de la requête : coordonnées arrondies à 0,01° (≈ 1 km), 30 jours de passé, 8 jours de prévision. */
export function openMeteoUrl(location: { lat: number; lon: number }, timeZone = 'Europe/Brussels'): string {
  const p = new URLSearchParams({
    latitude: location.lat.toFixed(2),
    longitude: location.lon.toFixed(2),
    daily: DAILY.join(','),
    past_days: '30',
    forecast_days: '8',
    timezone: timeZone,
    wind_speed_unit: 'kmh',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

export class WeatherError extends Error {
  override name = 'WeatherError';
}

/** Transforme la réponse Open-Meteo en jours ; les jours incomplets sont ignorés. */
export function parseOpenMeteo(json: unknown): WeatherDay[] {
  const daily = (json as { daily?: Record<string, unknown[]> } | null)?.daily;
  if (!daily || !Array.isArray(daily.time)) throw new WeatherError('Réponse météo inattendue : champ « daily » absent.');
  const col = (name: string) => (Array.isArray(daily[name]) ? daily[name] : []);
  const [tMax, tMin, tMean, rad, gust] = DAILY.map(col) as [unknown[], unknown[], unknown[], unknown[], unknown[]];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const out: WeatherDay[] = [];
  daily.time.forEach((date, i) => {
    const mx = num(tMax[i]);
    const mn = num(tMin[i]);
    if (typeof date !== 'string' || mx === null || mn === null) return;
    out.push({
      date,
      tMax: mx,
      tMin: mn,
      tMean: num(tMean[i]) ?? Math.round(((mx + mn) / 2) * 10) / 10,
      radiation: num(rad[i]) ?? 0,
      gustMax: num(gust[i]) ?? 0,
    });
  });
  if (!out.length) throw new WeatherError('Réponse météo vide.');
  return out;
}
