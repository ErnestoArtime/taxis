import type { SupabaseClient } from '@supabase/supabase-js';

export class DriverLocationService {
  private lastUpdate = 0;

  constructor(
    private readonly supabase: SupabaseClient,
    private readonly driverId: string,
    private readonly tenantId: string
  ) {}

  startTracking(minIntervalMs = 10_000, onError?: (message: string) => void): number {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError?.('La geolocalización no está disponible. Usa HTTPS y permite acceso a tu ubicación.');
      return -1;
    }

    const watchId = navigator.geolocation.watchPosition(
      async position => {
        const now = Date.now();
        if (now - this.lastUpdate < minIntervalMs) return;
        this.lastUpdate = now;

        const { latitude, longitude } = position.coords;
        const capturedAt = new Date(position.timestamp).toISOString();

        try {
          const { error } = await this.supabase.from('driver_locations').insert({
            driver_id: this.driverId,
            tenant_id: this.tenantId,
            latitude,
            longitude,
            captured_at: capturedAt
          });
          if (error) throw error;

          await this.supabase
            .from('driver_presence')
            .update({ last_seen_at: new Date().toISOString() })
            .eq('driver_id', this.driverId);
        } catch (err) {
          onError?.('No se pudo actualizar la ubicación. Comprueba la conexión y el plan de la agencia.');
          console.error('[DriverLocationService] Failed to persist location update:', err);
        }
      },
      error => {
        onError?.(
          error.code === 1
            ? 'Permite el acceso a tu ubicación en el navegador.'
            : 'No se pudo obtener la ubicación. Reintenta al tener señal GPS.'
        );
        console.error('[DriverLocationService] Geolocation error:', error.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge: minIntervalMs,
        timeout: 30_000
      }
    );

    return watchId;
  }

  stopTracking(watchId: number): void {
    if (watchId < 0) return;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
  }
}
