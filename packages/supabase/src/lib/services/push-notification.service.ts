import type { SupabaseClient } from '@supabase/supabase-js';

export class PushNotificationService {
  private vapidPublicKey: string;

  constructor(
    private supabase: SupabaseClient,
    private tenantId: string,
    private profileId: string,
    vapidKey?: string
  ) {
    this.vapidPublicKey = vapidKey ?? '';
  }

  async requestPermission(): Promise<boolean> {
    if (!('Notification' in window)) {
      return false;
    }
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  async registerServiceWorker(swPath = '/service-worker.js'): Promise<ServiceWorkerRegistration | null> {
    if (!('serviceWorker' in navigator)) {
      return null;
    }
    try {
      return await navigator.serviceWorker.register(swPath);
    } catch {
      return null;
    }
  }

  async subscribeToPush(registration: ServiceWorkerRegistration): Promise<PushSubscription | null> {
    if (!this.vapidPublicKey) {
      return null;
    }
    try {
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(this.vapidPublicKey)
      });
      return subscription;
    } catch {
      return null;
    }
  }

  async saveSubscription(subscription: PushSubscription, platform: string): Promise<void> {
    const { error } = await this.supabase
      .from('device_tokens')
      .upsert({
        tenant_id: this.tenantId,
        profile_id: this.profileId,
        platform,
        token: JSON.stringify(subscription),
        last_seen_at: new Date().toISOString()
      }, { onConflict: 'profile_id,token' });

    if (error) {
      console.error('Error saving push subscription:', error.message);
    }
  }

  async unregister(): Promise<void> {
    const { error } = await this.supabase
      .from('device_tokens')
      .delete()
      .eq('profile_id', this.profileId);

    if (error) {
      console.error('Error unregistering push tokens:', error.message);
    }
  }

  async register(): Promise<boolean> {
    const granted = await this.requestPermission();
    if (!granted) {
      return false;
    }

    const registration = await this.registerServiceWorker();
    if (!registration) {
      return false;
    }

    const subscription = await this.subscribeToPush(registration);
    if (!subscription) {
      return false;
    }

    await this.saveSubscription(subscription, 'web-push');
    return true;
  }

  private urlBase64ToUint8Array(base64String: string): ArrayBuffer {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const bytes = new Uint8Array(rawData.length);
    for (let index = 0; index < rawData.length; index += 1) {
      bytes[index] = rawData.charCodeAt(index);
    }
    return bytes.buffer;
  }
}
