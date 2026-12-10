import type { AppEnvironment } from './app-environment';

export interface TaxiRuntimeConfig {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
  tenantSlug?: string;
  realtimeEnabled?: boolean;
  agencyDemo?: boolean;
  brandAssetsPath?: string;
}

export function createAppEnvironment(production: boolean): AppEnvironment {
  const runtime = (globalThis as typeof globalThis & { __TAXI_CONFIG__?: TaxiRuntimeConfig }).__TAXI_CONFIG__;
  // The browser never selects the production tenant. An explicitly enabled loopback demo is the only exception.
  const demo =
    !production &&
    runtime?.agencyDemo === true &&
    typeof location !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const canonical = runtime?.tenantSlug ?? 'habana';
  const valid = (s: string | null) => !!s && /^[a-z0-9][a-z0-9-]{0,62}$/.test(s);
  let selected = canonical;
  if (demo) {
    const requested = new URLSearchParams(location.search).get('agencia');
    try {
      if (valid(requested)) localStorage.setItem('taxi-demo-agency', requested!);
      const saved = localStorage.getItem('taxi-demo-agency');
      if (valid(saved)) selected = saved!;
    } catch {
      if (valid(requested)) selected = requested!;
    }
  }
  return {
    production,
    supabaseUrl:
      runtime?.supabaseUrl === '__SAME_ORIGIN__' ? location.origin : (runtime?.supabaseUrl ?? 'http://127.0.0.1:8150'),
    supabasePublishableKey: runtime?.supabasePublishableKey ?? '',
    tenantSlug: selected,
    agencyMode: demo ? 'demo' : 'fixed',
    mapProvider: 'leaflet',
    logLevel: production ? 'warn' : 'info'
  };
}
