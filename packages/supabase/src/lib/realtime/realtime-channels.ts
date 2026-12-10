import { SupabaseClient } from '@supabase/supabase-js';

// Bounded polling keeps the VPS MVP updated without another backend service.
function watch(onChange: (payload: unknown) => void) {
  let busy = false;
  let stopped = false;
  const refresh = async () => {
    if (busy || stopped || (typeof document !== 'undefined' && document.hidden)) return;
    busy = true;
    try {
      await Promise.resolve(onChange({ source: 'poll' }));
    } catch (error) {
      console.error('No se pudo actualizar la vista', error);
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => {
    void refresh();
  }, 5000);
  if (typeof window !== 'undefined') window.addEventListener('focus', refresh);
  return {
    unsubscribe() {
      stopped = true;
      clearInterval(timer);
      if (typeof window !== 'undefined') window.removeEventListener('focus', refresh);
    }
  };
}
export function subscribeToRide(
  _supabase: SupabaseClient,
  _rideRequestId: string,
  onChange: (payload: unknown) => void
) {
  return watch(onChange);
}
export function subscribeToTenantOperations(
  _supabase: SupabaseClient,
  _tenantId: string,
  onChange: (payload: unknown) => void
) {
  return watch(onChange);
}
