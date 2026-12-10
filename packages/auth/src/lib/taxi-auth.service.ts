import { Injectable, inject, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { createTaxiSupabaseClient, TaxiSupabaseClient, TenantsRepository } from '@taxi/supabase';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { TAXI_AUTH_CONFIG } from './taxi-auth.config';

export interface AuthUser {
  id: string;
  email?: string;
  appMetadata: Record<string, unknown>;
  userMetadata: Record<string, unknown>;
}

export interface UserProfile {
  id: string;
  tenantId: string;
  role: 'customer' | 'driver' | 'tenant_admin' | 'platform_admin';
  displayName: string;
  phone?: string;
  avatarUrl?: string;
}

@Injectable({ providedIn: 'root' })
export class TaxiAuthService implements OnDestroy {
  private config = inject(TAXI_AUTH_CONFIG);
  private supabase: TaxiSupabaseClient = createTaxiSupabaseClient(
    this.config.supabaseUrl,
    this.config.supabasePublishableKey
  );
  private tenantsRepo = new TenantsRepository(this.supabase);

  private initPromise?: Promise<void>;
  private currentUserSubject = new BehaviorSubject<AuthUser | null>(null);
  private currentProfileSubject = new BehaviorSubject<UserProfile | null>(null);
  private loadingSubject = new BehaviorSubject<boolean>(true);
  private authSubscription: { data: { subscription: { unsubscribe: () => void } } } | null = null;

  currentUser$ = this.currentUserSubject.asObservable();
  currentProfile$ = this.currentProfileSubject.asObservable();
  loading$ = this.loadingSubject.asObservable();

  get client(): TaxiSupabaseClient {
    return this.supabase;
  }

  get userId(): string | undefined {
    const id = this.currentUserSubject.value?.id;
    if (this.config.agencyMode === 'fixed' && this.currentProfileSubject.value?.id !== id) return undefined;
    return id;
  }

  get tenantId(): string | undefined {
    return this.userRole === 'platform_admin'
      ? (localStorage.getItem('taxi-admin-agency') ?? this.currentProfileSubject.value?.tenantId)
      : this.currentProfileSubject.value?.tenantId;
  }

  get userRole(): UserProfile['role'] | undefined {
    return this.currentProfileSubject.value?.role;
  }

  async init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    return this.initPromise;
  }

  async ensureInitialized(): Promise<void> {
    await this.init();
  }

  async signInWithEmail(email: string, password: string): Promise<{ profile?: UserProfile; error?: string }> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: error.message };
    }

    if (!data.user) {
      return { error: 'No se recibio usuario autenticado.' };
    }

    this.currentUserSubject.next(this.mapUser(data.user));
    const profile = await this.loadProfile(data.user.id);
    if (!profile) {
      if (this.config.agencyMode === 'fixed') {
        await this.supabase.auth.signOut({ scope: 'local' });
        this.currentUserSubject.next(null);
        this.currentProfileSubject.next(null);
        return { error: 'No se pudo verificar tu cuenta en esta agencia. Comprueba la cuenta o vuelve a intentarlo.' };
      }
      await this.signOut();
      return { error: 'El usuario no tiene perfil operativo configurado.' };
    }

    return { profile };
  }

  async signUpWithEmail(
    email: string,
    password: string,
    profile: { displayName: string; phone?: string }
  ): Promise<{ error?: string }> {
    const tenantSlug = this.config.tenantSlug;
    const { data: tenantData, error: tenantError } = await this.tenantsRepo.getBrandingBySlug(tenantSlug);
    if (tenantError || !tenantData) {
      return { error: 'Tenant no encontrado o inactivo.' };
    }

    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: profile.displayName,
          phone: profile.phone
        }
      }
    });

    if (error) {
      return { error: error.message };
    }

    if (data.user) {
      const { error: profileError } = await this.supabase.rpc('register_customer_for_tenant', {
        tenant_slug: tenantSlug,
        display_name: profile.displayName,
        phone: profile.phone ?? null
      });

      if (profileError) {
        return { error: profileError.message };
      }
    }

    return {};
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
    this.currentUserSubject.next(null);
    this.currentProfileSubject.next(null);
  }

  async refreshProfile(): Promise<void> {
    const user = this.currentUserSubject.value;
    if (user) {
      await this.loadProfile(user.id);
    }
  }

  private async initialize(): Promise<void> {
    try {
      const {
        data: { session }
      } = await this.supabase.auth.getSession();
      if (session?.user) {
        this.currentUserSubject.next(this.mapUser(session.user));
        await this.loadProfile(session.user.id);
      }

      this.authSubscription = this.supabase.auth.onAuthStateChange(
        (_event: AuthChangeEvent, session: Session | null) => {
          if (session?.user) {
            this.currentUserSubject.next(this.mapUser(session.user));
            // Auth callbacks run under the session lock. Defer DB work.
            setTimeout(() => {
              void this.loadProfile(session.user.id);
            }, 0);
          } else {
            this.currentUserSubject.next(null);
            this.currentProfileSubject.next(null);
          }
        }
      );
    } catch {
      this.currentUserSubject.next(null);
      this.currentProfileSubject.next(null);
    } finally {
      this.loadingSubject.next(false);
    }
  }

  private async loadProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await this.supabase.from('profiles').select('*').eq('id', userId).single();

    if (this.currentUserSubject.value?.id !== userId) return null;
    if (error || !data) {
      this.currentProfileSubject.next(null);
      return null;
    }

    if (this.config.agencyMode === 'fixed') {
      // This is the passenger app. Other product roles have their own entry points.
      const { data: agency, error: unavailable } = await this.tenantsRepo.getBrandingBySlug(this.config.tenantSlug);
      if (this.currentUserSubject.value?.id !== userId) return null;
      if (
        unavailable ||
        !agency ||
        !data.tenant_id ||
        agency['tenant_id'] !== data.tenant_id ||
        data.role !== 'customer'
      ) {
        this.currentProfileSubject.next(null);
        return null;
      }
    }
    const profile: UserProfile = {
      id: data.id,
      tenantId: data.tenant_id,
      role: data.role,
      displayName: data.display_name,
      phone: data.phone,
      avatarUrl: data.avatar_url
    };
    this.currentProfileSubject.next(profile);
    return profile;
  }

  ngOnDestroy(): void {
    this.authSubscription?.data.subscription.unsubscribe();
  }

  private mapUser(user: unknown): AuthUser {
    const u = user as {
      id: string;
      email?: string;
      app_metadata: Record<string, unknown>;
      user_metadata: Record<string, unknown>;
    };
    return {
      id: u.id,
      email: u.email,
      appMetadata: u.app_metadata,
      userMetadata: u.user_metadata
    };
  }
}
