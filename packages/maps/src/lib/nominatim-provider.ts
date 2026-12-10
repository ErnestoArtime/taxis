import { MapProvider } from './map-provider';
import { Coordinates, Place } from './coordinates';
import { Route, RouteRequest } from './route';

export class NominatimMapProvider implements MapProvider {
  private readonly geocoderUrl: string;
  private readonly routingUrl: string;
  private lastRequestTime = 0;
  private readonly minInterval = 1100;

  constructor(_appName = 'TaxiPlatform/0.1') {
    const runtime = (
      globalThis as typeof globalThis & { __TAXI_CONFIG__?: { geocoderUrl?: string; routingUrl?: string } }
    ).__TAXI_CONFIG__;
    this.geocoderUrl = runtime?.geocoderUrl?.replace(/\/$/, '') ?? '';
    this.routingUrl = runtime?.routingUrl?.replace(/\/$/, '') ?? '';
  }

  private async rateLimit(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed < this.minInterval) {
      await new Promise(resolve => setTimeout(resolve, this.minInterval - elapsed));
    }
    this.lastRequestTime = Date.now();
  }

  private async fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      return res;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async geocode(address: string): Promise<Place | null> {
    if (!this.geocoderUrl) return null;
    await this.rateLimit();
    const url = `${this.geocoderUrl}/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
    const res = await this.fetchWithTimeout(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    if (!data || data.length === 0) return null;
    return {
      coordinates: { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) },
      address: data[0].display_name
    };
  }

  async autocomplete(query: string): Promise<Place[]> {
    if (!this.geocoderUrl) return [];
    await this.rateLimit();
    const url = `${this.geocoderUrl}/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`;
    const res = await this.fetchWithTimeout(url);
    if (!res || !res.ok) return [];
    try {
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) return [];
      return (data as Array<{ lat: string; lon: string; display_name: string }>).slice(0, 5).map(item => ({
        coordinates: { lat: parseFloat(item.lat), lng: parseFloat(item.lon) },
        address: item.display_name
      }));
    } catch {
      return [];
    }
  }

  async reverseGeocode(coordinates: Coordinates): Promise<Place | null> {
    if (!this.geocoderUrl) return null;
    await this.rateLimit();
    const url = `${this.geocoderUrl}/reverse?format=json&lat=${coordinates.lat}&lon=${coordinates.lng}`;
    const res = await this.fetchWithTimeout(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    if (!data || !data.display_name) return null;
    return {
      coordinates,
      address: data.display_name
    };
  }

  async getRoute(request: RouteRequest): Promise<Route | null> {
    if (!this.routingUrl) return null;
    await this.rateLimit();
    const url = `${this.routingUrl}/route/v1/driving/${request.origin.lng},${request.origin.lat};${request.destination.lng},${request.destination.lat}?overview=full&geometries=geojson&steps=false`;
    const res = await this.fetchWithTimeout(url);
    if (!res || !res.ok) return null;
    const data = await res.json();
    if (!data || !data.routes || data.routes.length === 0) return null;
    const route = data.routes[0];
    return {
      origin: request.origin,
      destination: request.destination,
      distanceKm: Math.round((route.distance / 1000) * 100) / 100,
      durationMinutes: Math.round(route.duration / 60),
      polyline: JSON.stringify(route.geometry)
    };
  }

  async getDistanceKm(origin: Coordinates, destination: Coordinates): Promise<number> {
    const route = await this.getRoute({ origin, destination });
    return route?.distanceKm ?? this.haversine(origin, destination);
  }

  async getDurationMinutes(origin: Coordinates, destination: Coordinates): Promise<number> {
    const route = await this.getRoute({ origin, destination });
    return route?.durationMinutes ?? (this.haversine(origin, destination) / 40) * 60;
  }

  private haversine(a: Coordinates, b: Coordinates): number {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const sinDLat = Math.sin(dLat / 2);
    const sinDLng = Math.sin(dLng / 2);
    const a2 =
      sinDLat * sinDLat + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinDLng * sinDLng;
    return R * 2 * Math.atan2(Math.sqrt(a2), Math.sqrt(1 - a2));
  }
}
