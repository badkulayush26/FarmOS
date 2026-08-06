import type { DailyForecast, Weather } from '@/lib/types';

/*
  Weather comes from Open-Meteo: free, no API key, no rate-limit signup, and
  it covers India at a useful resolution. That matters here — an app for
  smallholders cannot depend on the farmer holding a paid API account.

  Everything runs server-side, so no key or origin ever reaches the browser.
*/

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/** Rain over this in a day makes field work miserable or pointless. */
const HEAVY_RAIN_MM = 5;
/** Spray drifts and wastes chemical above roughly this. */
const SPRAY_WIND_LIMIT_KPH = 15;
/** Rain within a few hours of spraying washes it straight off. */
const SPRAY_RAIN_LIMIT_MM = 1;

export const weatherLabels: Record<number, string> = {
  0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy',
  45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm',
};

export function weatherIcon(code: number): string {
  if (code === 0 || code === 1) return 'clear_day';
  if (code === 2 || code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'foggy';
  if (code >= 95) return 'thunderstorm';
  if (code >= 80) return 'rainy';
  if (code >= 71 && code <= 75) return 'weather_snowy';
  if (code >= 51) return 'rainy';
  return 'cloud';
}

/** Turns "Koha, Sagar, Madhya Pradesh" into coordinates. */
export async function geocodeFarm(
  village: string | null, district: string | null, state: string | null
): Promise<{ latitude: number; longitude: number; label: string } | null> {
  const query = [village, district, state].filter(Boolean).join(', ');
  if (!query) return null;

  // Try the most specific name first, then fall back to the district. A
  // village often is not in the gazetteer; the district always is.
  for (const term of [village, district].filter(Boolean) as string[]) {
    try {
      const url = `${GEOCODE_URL}?name=${encodeURIComponent(term)}&count=5&country=IN&language=en&format=json`;
      const res = await fetch(url, { next: { revalidate: 86400 } });
      if (!res.ok) continue;

      const json = await res.json();
      const results = (json?.results ?? []) as {
        latitude: number; longitude: number; name: string;
        admin1?: string; admin2?: string;
      }[];
      if (results.length === 0) continue;

      // Prefer a hit whose state matches what the farm told us.
      const match = state
        ? results.find((r) => r.admin1?.toLowerCase().includes(state.toLowerCase()))
        : null;
      const pick = match ?? results[0];

      return {
        latitude: pick.latitude,
        longitude: pick.longitude,
        label: [pick.name, pick.admin1].filter(Boolean).join(', '),
      };
    } catch {
      // Network trouble is not worth failing a page render over.
    }
  }
  return null;
}

/**
 * Seven-day forecast plus a spray verdict for today.
 * Returns null rather than throwing — weather is a nice-to-have, and a farm
 * dashboard must still render when the service is unreachable.
 */
export async function getWeather(
  latitude: number, longitude: number
): Promise<Weather | null> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: [
      'weather_code', 'temperature_2m_max', 'temperature_2m_min',
      'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max',
    ].join(','),
    timezone: 'Asia/Kolkata',
    forecast_days: '7',
  });

  try {
    const res = await fetch(`${FORECAST_URL}?${params}`, {
      // One refresh an hour is plenty; forecasts do not move faster.
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const json = await res.json();

    const d = json.daily;
    if (!d?.time) return null;

    const days: DailyForecast[] = d.time.map((date: string, i: number) => ({
      date,
      minC: Math.round(d.temperature_2m_min[i]),
      maxC: Math.round(d.temperature_2m_max[i]),
      rainMm: Number(d.precipitation_sum[i] ?? 0),
      rainChance: Number(d.precipitation_probability_max[i] ?? 0),
      windKph: Math.round(d.wind_speed_10m_max[i] ?? 0),
      code: Number(d.weather_code[i] ?? 0),
    }));

    const c = json.current;
    const current = c
      ? {
          tempC: Math.round(c.temperature_2m),
          windKph: Math.round(c.wind_speed_10m),
          humidity: Math.round(c.relative_humidity_2m),
          code: Number(c.weather_code ?? 0),
        }
      : null;

    return {
      updatedAt: new Date().toISOString(),
      current,
      days,
      spray: sprayVerdict(days[0], days[1], current?.windKph ?? days[0]?.windKph ?? 0),
    };
  } catch {
    return null;
  }
}

/**
 * Whether today is worth spraying. This is the single most useful thing
 * weather can tell a farmer: spraying before rain washes the chemical off,
 * and spraying into wind blows it onto the next field. Both waste money
 * that has already been spent.
 */
function sprayVerdict(
  today: DailyForecast | undefined,
  tomorrow: DailyForecast | undefined,
  windNow: number
): { ok: boolean; reason: string } {
  if (!today) return { ok: true, reason: 'No forecast available.' };

  if (today.rainMm >= SPRAY_RAIN_LIMIT_MM) {
    return {
      ok: false,
      reason: `${today.rainMm.toFixed(1)} mm rain expected today — spray will wash off.`,
    };
  }
  if (today.rainChance >= 60) {
    return {
      ok: false,
      reason: `${today.rainChance}% chance of rain today — wait for a clearer day.`,
    };
  }
  if (windNow > SPRAY_WIND_LIMIT_KPH) {
    return {
      ok: false,
      reason: `Wind is ${windNow} km/h — spray will drift. Try early morning.`,
    };
  }
  if (tomorrow && tomorrow.rainMm >= HEAVY_RAIN_MM) {
    return {
      ok: true,
      reason: `Good today, but ${tomorrow.rainMm.toFixed(1)} mm rain tomorrow — spray now if you can.`,
    };
  }
  return { ok: true, reason: 'Clear and calm enough to spray.' };
}

/** Days in the next week with enough rain to stop field work. */
export function rainyDays(days: DailyForecast[]): DailyForecast[] {
  return days.filter((d) => d.rainMm >= HEAVY_RAIN_MM);
}
