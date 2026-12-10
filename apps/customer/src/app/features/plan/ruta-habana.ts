// Read-only integration. Preview metrics must never be passed to the booking/pricing code.
export type PlanStop = 'pickup' | 'destination';
export type MapPoint = { lat: number; lng: number };
export type MapPlace = MapPoint & { label: string; approximate: boolean; detail?: string; completion?: string };
export type CarPreview = { km: number; seconds: number; line: [number, number][] };

export function mapPoint(lat: unknown, lng: unknown): MapPoint | undefined {
  return typeof lat === 'number' && typeof lng === 'number' && lat >= 19 && lat <= 24 && lng >= -86 && lng <= -73
    ? { lat, lng }
    : undefined;
}

export function previewFrom(raw: unknown): CarPreview | null {
  const response = record(raw);
  const route =
    response?.['mode'] === 'auto' && Array.isArray(response['routes']) ? record(response['routes'][0]) : null;
  if (!route) return null;
  const { km, seconds, line } = route;
  if (
    typeof km !== 'number' ||
    !Number.isFinite(km) ||
    km <= 0 ||
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    !Array.isArray(line) ||
    line.length < 2 ||
    line.length > 100000
  )
    return null;
  const points: [number, number][] = [];
  for (const pair of line) {
    const point = Array.isArray(pair) && pair.length === 2 ? mapPoint(pair[1], pair[0]) : undefined;
    if (!point) return null;
    points.push([point.lat, point.lng]);
  }
  return { km, seconds, line: points };
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function placesFrom(raw: unknown, exact: boolean): { places: MapPlace[]; hint?: string } {
  const data = record(raw);
  const results = Array.isArray(data?.['places']) ? data['places'].slice(0, 6) : [];
  const places: MapPlace[] = [];
  for (const item of results) {
    const place = record(item);
    if (!place) continue;
    const point = mapPoint(place['lat'], place['lon']);
    const label = typeof place['label'] === 'string' ? place['label'].trim() : '';
    const detail = [place['barrio'], place['area']]
      .filter(v => typeof v === 'string' && v && !label.includes(v))
      .join(' · ');
    // A completion may represent search text rather than a confirmed exact point.
    if (!exact && place['completion'] === true && label) {
      places.push({
        ...(point ?? { lat: 0, lng: 0 }),
        label: label.slice(0, 180),
        approximate: true,
        detail,
        completion: (typeof place['name'] === 'string' && place['name'].trim() ? place['name'] : label).slice(0, 180)
      });
    } else if (point) {
      places.push({
        ...point,
        label: (label || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`).slice(0, 180),
        approximate:
          place['approximate'] === true ||
          ['calle', 'cuadra', 'barrio', 'municipio', 'localidad', 'zona'].includes(
            String(place['precision'] ?? place['kind'])
          ),
        detail
      });
    }
  }
  return { places, hint: typeof data?.['suggestion'] === 'string' ? data['suggestion'].slice(0, 220) : undefined };
}

export class RutaHabanaClient {
  private readonly request: typeof fetch;

  constructor(request: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this.request = request;
  }

  async pilotAgency(signal: AbortSignal): Promise<string | null> {
    try {
      const response = await this.request('/assets/ruta-habana-pilot.json', {
        signal,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error'
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return null;
      const agency = record(await response.json())?.['agency'];
      return typeof agency === 'string' && /^[a-z0-9][a-z0-9-]{2,48}$/.test(agency) ? agency : null;
    } catch {
      return null;
    }
  }

  private async read(
    path: 'suggest' | 'place' | 'reverse' | 'route',
    params: Record<string, string>,
    signal: AbortSignal
  ): Promise<unknown> {
    const response = await this.request('/ruta-habana-api/' + path + '?' + new URLSearchParams(params), {
      signal,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' }
    });
    if (path === 'route' && response.status === 422) return null;
    if (!response.ok) throw new Error('Rutas Habana no está disponible para esta consulta.');
    return response.json();
  }

  async search(q: string, stop: PlanStop, exact: boolean, signal: AbortSignal) {
    const limit = exact ? 180 : 100;
    q = q.trim();
    if (q.length < 3 || q.length > limit) return { places: [] };
    return placesFrom(
      await this.read(exact ? 'place' : 'suggest', { q, role: stop === 'pickup' ? 'origin' : 'destination' }, signal),
      exact
    );
  }

  async reverse(point: MapPoint, signal: AbortSignal): Promise<string> {
    const result = record(await this.read('reverse', { lat: String(point.lat), lon: String(point.lng) }, signal));
    const place = record(result?.['place']);
    return [place?.['label'], place?.['barrio'], place?.['area']]
      .filter((v, index, all) => typeof v === 'string' && v && all.indexOf(v) === index)
      .join(' · ')
      .slice(0, 180);
  }

  async carRoute(a: MapPoint, b: MapPoint, signal: AbortSignal): Promise<CarPreview | null> {
    return previewFrom(
      await this.read(
        'route',
        {
          alat: String(a.lat),
          alon: String(a.lng),
          blat: String(b.lat),
          blon: String(b.lng),
          mode: 'auto'
        },
        signal
      )
    );
  }
}
