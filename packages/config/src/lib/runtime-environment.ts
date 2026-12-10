import type { AppEnvironment } from './app-environment';

export interface TaxiRuntimeConfig {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
  tenantSlug?: string;
  realtimeEnabled?: boolean;
}

export function createAppEnvironment(production: boolean): AppEnvironment {
  const runtime = (globalThis as typeof globalThis & { __TAXI_CONFIG__?: TaxiRuntimeConfig }).__TAXI_CONFIG__;
  const requested = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('agencia') : null;
  if (requested && /^[a-z0-9][a-z0-9-]{2,48}$/.test(requested)) {
    localStorage.setItem('taxi-agency', requested);
  }
  const selected = typeof localStorage !== 'undefined' ? localStorage.getItem('taxi-agency') : null;
  return {
    production,
    supabaseUrl:
      runtime?.supabaseUrl === '__SAME_ORIGIN__' ? location.origin : (runtime?.supabaseUrl ?? 'http://127.0.0.1:8150'),
    supabasePublishableKey: runtime?.supabasePublishableKey ?? '',
    tenantSlug: selected ?? runtime?.tenantSlug ?? 'habana',
    mapProvider: 'leaflet',
    logLevel: production ? 'warn' : 'info'
  };
}
