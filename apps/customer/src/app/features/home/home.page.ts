import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe, NgIf, NgFor } from '@angular/common';
import { IonButton, IonContent, IonNote } from '@ionic/angular/standalone';
import { ToastController } from '@ionic/angular/standalone';
import { TaxiAuthService } from '@taxi/auth';
import {
  BookingsRepository,
  NotificationsRepository,
  TenantsRepository,
  subscribeToTenantOperations
} from '@taxi/supabase';
import type { RideRequest } from '@taxi/domain';

@Component({
  standalone: true,
  imports: [DatePipe, NgIf, NgFor, IonButton, IonContent, IonNote, RouterLink],
  template: `
    <ion-content class="ion-padding"
      ><div class="customer-home">
        <section class="home-opening">
          <div>
            <span class="desk-label">Pasajeros / Actividad</span>
            <h1>Mis viajes</h1>
            <p>Reserva con tu agencia y sigue cada paso de tu viaje.</p>
          </div>
          <ion-button routerLink="/plan">Nueva reserva <span aria-hidden="true">↗</span></ion-button>
        </section>
        <p *ngIf="loading" class="empty-state">Cargando tus viajes…</p>
        <ion-note *ngIf="error" color="danger" role="alert">{{ error }}</ion-note>
        <ion-button *ngIf="error" fill="outline" (click)="loadData()">Reintentar</ion-button>
        <ng-container *ngIf="!loading && !error">
          <section class="active-trip" *ngIf="activeRide">
            <div class="active-trip-heading">
              <span class="trip-indicator"></span><strong>Tu viaje activo</strong
              ><span class="status-label">{{ statusLabel(activeRide.status) }}</span>
            </div>
            <h2>{{ activeRide.pickup_address }}</h2>
            <p class="destination">→ {{ activeRide.dropoff_address || 'Destino a convenir' }}</p>
            <div class="trip-footer">
              <span>{{ activeRide.pickup_at | date: 'short' }}</span
              ><ion-button fill="outline" [routerLink]="['/rides', activeRide.id]">Ver seguimiento</ion-button>
            </div>
          </section>
          <section class="journey-history">
            <div class="section-heading">
              <h2>Tus últimos viajes</h2>
              <span class="muted">{{ recentRides.length }} recientes</span>
            </div>
            <div class="ride-list" *ngIf="recentRides.length; else noTrips">
              <a class="ride-row" *ngFor="let ride of recentRides" [routerLink]="['/rides', ride.id]">
                <span class="ride-day"
                  >{{ ride.pickup_at | date: 'dd' }}<small>{{ ride.pickup_at | date: 'MMM' }}</small></span
                >
                <span class="ride-route"
                  ><strong>{{ ride.pickup_address }}</strong
                  ><span>→ {{ ride.dropoff_address || 'Destino a convenir' }}</span
                  ><small>{{ ride.pickup_at | date: 'shortTime' }}</small></span
                >
                <span class="ride-state">{{ statusLabel(ride.status) }} <span aria-hidden="true">↗</span></span>
              </a>
            </div>
            <ng-template #noTrips
              ><div class="empty-state">
                <h2>Aún no tienes viajes</h2>
                <p>Cuando hagas una reserva, podrás consultar aquí su estado y sus detalles.</p>
                <ion-button fill="outline" routerLink="/plan">Reservar taxi</ion-button>
              </div></ng-template
            >
          </section>
        </ng-container>
      </div></ion-content
    >
  `,
  styles: [
    `
      /* Hallmark · genre: modern-minimal · macrostructure: Workbench · design-system: design.md · designed-as-app */
      .customer-home {
        max-width: 60rem;
        margin: auto;
      }
      .home-opening {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-md);
        padding-block: var(--space-sm) var(--space-lg);
      }
      .home-opening p {
        margin: var(--space-xs) 0 0;
        color: var(--color-muted);
      }
      .home-opening ion-button span {
        margin-inline-start: var(--space-md);
      }
      .active-trip {
        padding: var(--space-md);
        border: 1px solid var(--color-rule);
        border-radius: var(--radius-card);
        background: var(--color-surface);
      }
      .active-trip-heading {
        display: flex;
        align-items: center;
        gap: var(--space-2xs);
        font-size: var(--text-xs);
        flex-wrap: wrap;
      }
      .trip-indicator {
        width: 0.5rem;
        height: 0.5rem;
        background: var(--color-accent);
        border-radius: var(--radius-pill);
      }
      .status-label {
        margin-inline-start: auto;
        color: var(--color-accent);
      }
      .active-trip h2 {
        margin: var(--space-md) 0 var(--space-2xs);
        font-size: var(--text-xl);
      }
      .destination {
        margin: 0;
        color: var(--color-muted);
      }
      .trip-footer {
        display: flex;
        justify-content: space-between;
        gap: var(--space-xs);
        align-items: center;
        flex-wrap: wrap;
        margin-top: var(--space-md);
        font-size: var(--text-xs);
      }
      .ride-list {
        border-top: 1px solid var(--color-rule);
      }
      .ride-row {
        display: grid;
        grid-template-columns: 2.75rem minmax(0, 1fr);
        gap: var(--space-sm);
        padding-block: var(--space-md);
        border-bottom: 1px solid var(--color-rule);
        text-decoration: none;
        color: var(--color-ink);
        white-space: normal;
      }
      .ride-day {
        font-family: var(--font-display);
        font-size: var(--text-xl);
        font-weight: 750;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
      }
      .ride-day small {
        display: block;
        font: 400 var(--text-xs) var(--font-body);
        color: var(--color-muted);
      }
      .ride-route {
        display: grid;
        gap: var(--space-3xs);
        min-width: 0;
      }
      .ride-route strong {
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .ride-route > span,
      .ride-route small {
        color: var(--color-muted);
      }
      .ride-route small {
        font-size: var(--text-xs);
      }
      .ride-state {
        grid-column: 2;
        display: flex;
        gap: var(--space-xs);
        justify-content: space-between;
        font-size: var(--text-xs);
        color: var(--color-accent);
      }
      @media (min-width: 40rem) {
        .active-trip {
          padding: var(--space-lg);
        }
        .ride-row {
          grid-template-columns: 3rem minmax(0, 1fr) auto;
          align-items: center;
        }
        .ride-state {
          grid-column: 3;
        }
      }
    `
  ]
})
export class HomePage implements OnInit, OnDestroy {
  private auth = inject(TaxiAuthService);
  private bookingsRepo = inject(BookingsRepository);
  private notificationsRepo = inject(NotificationsRepository);
  private tenantsRepo = new TenantsRepository(this.auth.client);
  private toastCtrl = inject(ToastController);

  tenantName = '';
  activeRide: RideRequest | null = null;
  recentRides: RideRequest[] = [];
  unreadCount = 0;
  loading = true;
  error = '';
  private channel: ReturnType<typeof subscribeToTenantOperations> | null = null;

  ngOnInit(): void {
    this.loadData();
    if (this.auth.tenantId)
      this.channel = subscribeToTenantOperations(this.auth.client, this.auth.tenantId, () => this.loadData(true));
  }
  ngOnDestroy(): void {
    this.channel?.unsubscribe();
  }

  async loadData(quiet = false): Promise<void> {
    if (!quiet) this.loading = true;
    this.error = '';

    try {
      const userId = this.auth.userId;
      if (!userId) {
        this.loading = false;
        return;
      }

      const tenantId = this.auth.tenantId;
      if (tenantId && !this.tenantName) {
        const { data: tenantData } = await this.tenantsRepo.getById(tenantId);
        if (tenantData) {
          this.tenantName = ((tenantData as Record<string, unknown>)['name'] as string) ?? 'Taxi';
        }
      }

      const [bookingsResult, notifResult] = await Promise.all([
        this.bookingsRepo.listForCustomer(userId),
        this.notificationsRepo.countUnread(userId)
      ]);
      if (bookingsResult.error) throw bookingsResult.error;

      if (bookingsResult.data) {
        this.activeRide =
          bookingsResult.data.find((r: RideRequest) =>
            ['requested', 'quoted', 'confirmed', 'driver_assigned', 'arriving', 'in_progress'].includes(r.status)
          ) ?? null;
        this.recentRides = bookingsResult.data.slice(0, 10);
      }

      if (notifResult.count !== null && notifResult.count !== undefined) {
        this.unreadCount = notifResult.count;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al cargar los datos';
      this.error = message;
      if (!quiet) {
        const toast = await this.toastCtrl.create({
          message: this.error,
          duration: 3000,
          color: 'danger'
        });
        await toast.present();
      }
    } finally {
      this.loading = false;
    }
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      requested: 'Solicitado',
      quoted: 'Con ofertas',
      confirmed: 'Confirmado',
      driver_assigned: 'Asignado',
      arriving: 'En camino',
      in_progress: 'En curso',
      completed: 'Completado',
      cancelled: 'Cancelado'
    };
    return labels[status] ?? status;
  }
  getStatusColor(status: string): string {
    const colors: Record<string, string> = {
      requested: 'warning',
      quoted: 'warning',
      confirmed: 'primary',
      driver_assigned: 'success',
      arriving: 'success',
      in_progress: 'tertiary',
      completed: 'medium',
      cancelled: 'danger'
    };
    return colors[status] ?? 'medium';
  }
}
