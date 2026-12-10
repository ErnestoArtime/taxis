import { Component, Input, inject, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription } from 'rxjs';
import { IconComponent } from '@taxi/ui';
import { TaxiAuthService } from './taxi-auth.service';
import { TAXI_AUTH_CONFIG } from './taxi-auth.config';

interface Agency {
  id: string;
  name: string;
  slug: string;
  primary_color: string;
  logo_url?: string | null;
  is_active: boolean;
}
interface Notice {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

@Component({
  selector: 'taxi-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <a class="skip-link" href="#main-content">Ir al contenido</a>
    <header class="workspace">
      <button
        *ngIf="auth.userId && admin"
        class="menu-toggle icon-control"
        (click)="menu.showModal()"
        aria-label="Abrir navegación"
      >
        <taxi-icon name="menu" />
      </button>
      <a class="brand" routerLink="/" [title]="brand?.name || 'Taxi'">
        <span class="brand-mark" [class.customer-mark]="app === 'customer'" aria-hidden="true">
          @if (app === 'customer') {
            <img [src]="brandImage" width="40" height="40" alt="" (error)="useDefaultMark()" />
          } @else {
            <taxi-icon name="route" />
          }
        </span>
        <span class="brand-copy"
          ><strong>{{ brand?.name || 'Taxi' }}</strong
          ><span>{{ appName }}</span></span
        >
      </a>
      <ng-container *ngIf="auth.userId; else publicAgency">
        <nav class="desktop-links" *ngIf="!admin" aria-label="Navegación principal">
          <a routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{ exact: true }">{{
            app === 'driver' ? 'Mi turno' : 'Mis viajes'
          }}</a>
          <a *ngIf="app === 'customer'" routerLink="/booking/new" routerLinkActive="current">Reservar taxi</a>
        </nav>
        <div class="workspace-actions">
          <button class="icon-control" popovertarget="notice-panel" aria-label="Avisos">
            <taxi-icon name="bell" /><span *ngIf="unread" class="unread">{{ unread }}</span>
          </button>
          <button class="account-control" popovertarget="account-panel" aria-label="Mi cuenta">
            <taxi-icon name="user" /><span>Mi cuenta</span>
          </button>
          <button class="logout" (click)="logout()">Salir</button>
        </div>
      </ng-container>
      <ng-template #publicAgency>
        <button *ngIf="allowDemo" class="agency-toggle" popovertarget="agency-panel">
          Agencia <taxi-icon name="settings" />
        </button>
      </ng-template>
    </header>

    <aside class="agency-rail" *ngIf="auth.userId && admin" aria-label="Navegación principal">
      <p class="rail-label">Tu espacio de trabajo</p>
      <ng-container [ngTemplateOutlet]="navigation" />
      <div class="rail-bottom">
        <label *ngIf="auth.userRole === 'platform_admin'"
          >Agencia operativa
          <select aria-label="Agencia operativa" [ngModel]="auth.tenantId" (ngModelChange)="switchAgency($event)">
            <option *ngFor="let a of agencies" [value]="a.id">{{ a.name }}</option>
          </select>
        </label>
        <p>Operaciones, equipo y cobros en un mismo lugar.</p>
      </div>
    </aside>
    <dialog #menu class="navigation-dialog" (click)="$event.target === menu && menu.close()">
      <div class="dialog-heading">
        <strong>Navegación</strong
        ><button class="icon-control" aria-label="Cerrar navegación" (click)="menu.close()">
          <taxi-icon name="close" />
        </button>
      </div>
      <nav aria-label="Menú de agencia" (click)="menu.close()"><ng-container [ngTemplateOutlet]="navigation" /></nav>
      <label *ngIf="auth.userRole === 'platform_admin'"
        >Agencia operativa
        <select aria-label="Agencia operativa móvil" [ngModel]="auth.tenantId" (ngModelChange)="switchAgency($event)">
          <option *ngFor="let a of agencies" [value]="a.id">{{ a.name }}</option>
        </select>
      </label>
    </dialog>
    <ng-template #navigation>
      <a routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{ exact: true }"
        ><taxi-icon name="grid" /><span>Inicio</span></a
      >
      <a routerLink="/dispatch" routerLinkActive="current"><taxi-icon name="route" /><span>Despacho</span></a>
      <a routerLink="/business" routerLinkActive="current"><taxi-icon name="car" /><span>Gestión</span></a>
      <a routerLink="/pricing" routerLinkActive="current"><taxi-icon name="wallet" /><span>Tarifas</span></a>
      <a routerLink="/settings" routerLinkActive="current"><taxi-icon name="settings" /><span>Marca</span></a>
    </ng-template>

    <nav class="mobile-dock" *ngIf="auth.userId && !admin" aria-label="Navegación móvil">
      <a routerLink="/" routerLinkActive="current" [routerLinkActiveOptions]="{ exact: true }"
        ><taxi-icon [name]="app === 'driver' ? 'car' : 'home'" /><span>{{
          app === 'driver' ? 'Mi turno' : 'Mis viajes'
        }}</span></a
      >
      <a *ngIf="app === 'customer'" routerLink="/booking/new" routerLinkActive="current"
        ><taxi-icon name="route" /><span>Reservar</span></a
      >
      <button popovertarget="account-panel"><taxi-icon name="user" /><span>Mi cuenta</span></button>
    </nav>

    <div *ngIf="allowDemo" id="agency-panel" popover class="workspace-popover">
      <div class="agency-heading">
        <div>
          <span class="desk-label">Servicio de taxi</span>
          <h2>Elige tu agencia</h2>
        </div>
        <button
          type="button"
          class="icon-control"
          popovertarget="agency-panel"
          popovertargetaction="hide"
          aria-label="Cerrar selector de agencia"
        >
          <taxi-icon name="close" />
        </button>
      </div>
      <p>Tu cuenta y tus reservas estarán vinculadas a esta agencia.</p>
      <label
        >Agencia<select
          aria-label="Seleccionar agencia"
          [ngModel]="selectedSlug"
          (ngModelChange)="selectPublicAgency($event)"
        >
          <option *ngFor="let a of agencies" [value]="a.slug">{{ a.name }}</option>
        </select></label
      >
    </div>
    <div id="notice-panel" popover class="workspace-popover">
      <h2>
        Avisos <span *ngIf="unread">({{ unread }})</span>
      </h2>
      <p *ngIf="!notices.length">No tienes avisos nuevos. Las novedades de tus viajes aparecerán aquí.</p>
      <article *ngFor="let n of notices">
        <strong>{{ n.title }}</strong>
        <p>{{ n.body }}</p>
        <button *ngIf="!n.read_at" (click)="markRead(n)">Marcar leído</button>
      </article>
    </div>
    <div id="account-panel" popover class="workspace-popover">
      <h2>Mi cuenta</h2>
      <p>Actualiza tu acceso a {{ brand?.name || 'tu agencia' }}.</p>
      <form (ngSubmit)="changePassword()">
        <label
          >Nueva contraseña<input
            name="newPassword"
            type="password"
            autocomplete="new-password"
            minlength="10"
            [(ngModel)]="newPassword"
            required
            aria-describedby="password-help"
        /></label>
        <p id="password-help" class="helper">Usa al menos 10 caracteres.</p>
        <button type="submit" [disabled]="changingPassword || newPassword.length < 10">
          {{ changingPassword ? 'Guardando…' : 'Cambiar contraseña' }}
        </button>
        <p role="status" *ngIf="accountMessage">{{ accountMessage }}</p>
      </form>
      <button class="account-signout" (click)="logout()">Cerrar sesión</button>
    </div>
    <p class="connection" *ngIf="error" role="status">{{ error }}</p>
  `,
  styleUrl: '../../../ui/src/lib/workspace.scss'
})
export class WorkspaceComponent implements OnInit, OnDestroy {
  @Input() app: 'customer' | 'driver' | 'admin' = 'customer';
  auth = inject(TaxiAuthService);
  private config = inject(TAXI_AUTH_CONFIG);
  private router = inject(Router);
  agencies: Agency[] = [];
  notices: Notice[] = [];
  error = '';
  newPassword = '';
  changingPassword = false;
  accountMessage = '';
  selectedSlug = this.config.tenantSlug;
  private subscription?: Subscription;
  private timer?: ReturnType<typeof setInterval>;
  get admin(): boolean {
    return this.auth.userRole === 'tenant_admin' || this.auth.userRole === 'platform_admin';
  }
  readonly defaultMark = '/assets/brand/taxi.svg';
  private failedLogo: string | null = null;
  get allowDemo(): boolean {
    return this.app === 'customer' && this.config.agencyMode === 'demo';
  }
  get brandImage(): string {
    const raw = this.brand?.logo_url;
    if (!raw || raw === this.failedLogo) return this.defaultMark;
    try {
      const url = new URL(raw, location.origin);
      return url.origin === location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password
        ? url.href
        : this.defaultMark;
    } catch {
      return this.defaultMark;
    }
  }
  useDefaultMark(): void {
    this.failedLogo = this.brand?.logo_url ?? null;
  }
  get brand(): Agency | undefined {
    if (this.app === 'customer' && !this.allowDemo)
      return this.agencies.find(a => a.slug === this.config.tenantSlug && a.is_active);
    return this.agencies.find(a => (this.auth.userId ? a.id === this.auth.tenantId : a.slug === this.selectedSlug));
  }
  get unread(): number {
    return this.notices.filter(n => !n.read_at).length;
  }
  get appName(): string {
    return this.app === 'admin' ? 'Central de agencia' : this.app === 'driver' ? 'Conductores' : 'Reservas de taxi';
  }
  ngOnInit(): void {
    document.body.dataset['app'] = this.app;
    document.body.dataset['signedIn'] = this.auth.userId ? 'true' : 'false';
    void this.loadAgencies();
    this.subscription = this.auth.currentProfile$.subscribe(() => {
      document.body.dataset['signedIn'] = this.auth.userId ? 'true' : 'false';
      void this.loadNotices();
    });
    this.timer = setInterval(() => {
      if (!document.hidden) void this.loadNotices();
    }, 10000);
  }
  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.timer) clearInterval(this.timer);
  }
  private async loadAgencies(): Promise<void> {
    const fixed = this.app === 'customer' && !this.allowDemo;
    const { data, error } = fixed
      ? await this.auth.client
          .from('tenant_public_config')
          .select('id:tenant_id,name,slug,primary_color,logo_url,is_active')
          .eq('slug', this.config.tenantSlug)
          .eq('is_active', true)
          .limit(1)
      : await this.auth.client.from('tenants').select('id,name,slug,primary_color,logo_url,is_active').order('name');
    if (error) {
      this.error = fixed ? 'No se pudo cargar el nombre de la agencia.' : 'No se pudieron cargar las agencias.';
      return;
    }
    this.agencies = (data ?? []) as Agency[];
    const brand = this.brand;
    if (brand && /^#[0-9a-f]{6}$/i.test(brand.primary_color)) {
      document.documentElement.style.setProperty('--color-brand', brand.primary_color);
      const rgb = [1, 3, 5].map(start => parseInt(brand.primary_color.slice(start, start + 2), 16));
      const channels = rgb.map(v => {
        const n = v / 255;
        return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
      });
      const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      document.documentElement.style.setProperty(
        '--color-brand-ink',
        luminance < 0.18 ? 'var(--color-surface)' : 'var(--color-ink)'
      );
    }
  }
  private async loadNotices(): Promise<void> {
    if (!this.auth.userId) {
      this.notices = [];
      return;
    }
    const { data } = await this.auth.client
      .from('notifications')
      .select('id,title,body,read_at,created_at')
      .eq('recipient_id', this.auth.userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (data) this.notices = data as Notice[];
  }
  async markRead(n: Notice): Promise<void> {
    const { error } = await this.auth.client
      .from('notifications')
      .update({ read_at: new Date().toISOString(), status: 'read' })
      .eq('id', n.id);
    if (!error) await this.loadNotices();
  }
  selectPublicAgency(slug: string): void {
    if (!this.allowDemo || !this.agencies.some(a => a.slug === slug && a.is_active)) return;
    localStorage.setItem('taxi-demo-agency', slug);
    location.reload();
  }
  switchAgency(id: string): void {
    localStorage.setItem('taxi-admin-agency', id);
    location.reload();
  }
  async logout(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
  async changePassword(): Promise<void> {
    if (this.changingPassword || this.newPassword.length < 10) return;
    this.changingPassword = true;
    this.accountMessage = '';
    try {
      const { error } = await this.auth.client.auth.updateUser({ password: this.newPassword });
      if (error) throw error;
      this.newPassword = '';
      this.accountMessage = 'Contraseña actualizada.';
    } catch (error) {
      this.accountMessage = (error as { message?: string }).message ?? 'No se pudo cambiar la contraseña.';
    } finally {
      this.changingPassword = false;
    }
  }
}
