/**
 * Online services for Maps (only when internet is available and F3 has not killed coms):
 *  - Weather: Open-Meteo forecast API (no key). Results cached to NAV/weather-cache.json; cache is returned and
 *    clearly marked when live retrieval fails.
 *  - Elevation fallback: Open-Meteo elevation API (Copernicus DEM 90 m) when no local terrain pack covers a point.
 */
import { net } from 'electron';
import { GG } from '../core/ggpc';
import type { GgFs } from './ggfs';
import type { ComsKill } from './comsKill';

export interface WeatherResult { source: 'live' | 'cache'; fetchedAt: number; lat: number; lon: number; data: unknown; error?: string }

const CURRENT = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'precipitation', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'visibility'];
const HOURLY = ['temperature_2m', 'relative_humidity_2m', 'precipitation_probability', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'visibility', 'cloud_cover'];

export class NavService {
  constructor(private readonly ggfs: GgFs, private readonly kill: ComsKill) {}

  private async getJson(url: string): Promise<unknown> {
    if (this.kill.killed) throw new Error('COMS KILLED (F3)');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15_000);
    try {
      const r = await net.fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  async weather(lat: number, lon: number): Promise<WeatherResult> {
    const cacheFile = this.ggfs.pc(GG.weatherCache);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=${CURRENT.join(',')}&hourly=${HOURLY.join(',')}&forecast_hours=24&wind_speed_unit=kmh&timezone=auto`;
    try {
      const data = await this.getJson(url);
      const res: WeatherResult = { source: 'live', fetchedAt: Date.now(), lat, lon, data };
      await this.ggfs.writeText(cacheFile, JSON.stringify(res));
      return res;
    } catch (e) {
      const raw = await this.ggfs.readText(cacheFile).catch(() => null);
      if (raw) {
        try { const c = JSON.parse(raw) as WeatherResult; return { ...c, source: 'cache', error: (e as Error).message }; } catch { /* corrupt cache */ }
      }
      throw new Error(`WEATHER UNAVAILABLE: ${(e as Error).message}`);
    }
  }

  async elevation(points: Array<{ lat: number; lon: number }>): Promise<Array<number | null>> {
    const out: Array<number | null> = [];
    for (let i = 0; i < points.length; i += 100) {
      const chunk = points.slice(i, i + 100);
      const url = `https://api.open-meteo.com/v1/elevation?latitude=${chunk.map((p) => p.lat.toFixed(5)).join(',')}&longitude=${chunk.map((p) => p.lon.toFixed(5)).join(',')}`;
      const j = (await this.getJson(url)) as { elevation?: number[] };
      chunk.forEach((_, k) => out.push(typeof j.elevation?.[k] === 'number' ? j.elevation[k] : null));
    }
    return out;
  }
}
