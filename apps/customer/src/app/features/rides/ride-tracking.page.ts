import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent } from '@ionic/angular/standalone';
import { TaxiAuthService } from '@taxi/auth';
import { subscribeToRide } from '@taxi/supabase';
import type { RideRequest } from '@taxi/domain';
import { MapViewComponent } from '../../shared/map-view/map-view.component';

interface Quote {
  id: string;
  price: number;
  currency: string;
  expires_at: string;
}
interface Driver {
  display_name: string;
  phone: string;
  plate: string;
  make: string;
  model: string;
  latitude: number | null;
  longitude: number | null;
  captured_at: string | null;
}
interface Tracking {
  ride: RideRequest;
  driver: Driver | null;
  quotes: Quote[];
  payment: { status: string; amount: number; currency: string; provider: string } | null;
  review: { rating: number } | null;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonButton, IonContent, MapViewComponent],
  template: ` <ion-content class="ion-padding">
    <div class="page tracking-sheet">
      <p *ngIf="loading">Cargando viaje…</p>
      <p *ngIf="error" class="error" role="alert">{{ error }}</p>
      <ion-button *ngIf="error" fill="outline" (click)="loadRide()">Reintentar</ion-button>
      <ng-container *ngIf="data as t">
        <div class="status" role="status">
          <span>Estado de tu servicio</span>
          <h1>{{ labels[t.ride.status] || t.ride.status }}</h1>
        </div>
        <app-map-view
          *ngIf="t.ride.pickup_lat != null"
          [originCoords]="origin"
          [destinationCoords]="destination"
          [driverCoords]="driverPosition"
          [interactive]="false"
          [zoom]="13"
        ></app-map-view>
        <dl class="review-stops">
          <div>
            <dt><b aria-hidden="true">A</b> Recogida</dt>
            <dd>{{ t.ride.pickup_address }}</dd>
          </div>
          <div>
            <dt><b aria-hidden="true">B</b> Destino</dt>
            <dd>{{ t.ride.dropoff_address || 'A convenir' }}</dd>
          </div>
        </dl>
        <dl class="service-facts">
          <dt>Fecha</dt>
          <dd>{{ t.ride.pickup_at | date: 'short' }}</dd>
          <dt>Pasajeros</dt>
          <dd>{{ t.ride.passenger_count }}</dd>
          <dt>Precio {{ t.ride.final_price != null ? 'confirmado' : 'estimado' }}</dt>
          <dd class="price">{{ t.ride.final_price ?? t.ride.estimated_price | number: '1.2-2' }} {{ currency }}</dd>
        </dl>
        <section *ngIf="t.driver as d">
          <h2>Tu conductor</h2>
          <p>{{ d.display_name }} · {{ d.make }} {{ d.model }} · {{ d.plate }}</p>
          <a *ngIf="d.phone" [href]="'tel:' + d.phone">Llamar al conductor</a>
          <p *ngIf="d.captured_at">Última ubicación: {{ d.captured_at | date: 'shortTime' }}</p>
        </section>
        <section *ngIf="t.quotes.length && (t.ride.status === 'requested' || t.ride.status === 'quoted')">
          <h2>Cotizaciones disponibles</h2>
          <article *ngFor="let q of t.quotes">
            <strong>{{ q.price }} {{ q.currency }}</strong
            ><span>Válida hasta {{ q.expires_at | date: 'shortTime' }}</span>
            <ion-button (click)="acceptQuote(q)" [disabled]="busy">Aceptar cotización</ion-button>
          </article>
        </section>
        <section *ngIf="t.payment as p">
          <h2>Pago</h2>
          <p>{{ p.status === 'paid' ? 'Cobrado' : 'Pendiente de cobro' }} · {{ p.amount }} {{ p.currency }}</p>
        </section>
        <section *ngIf="t.ride.status === 'completed'">
          <p *ngIf="t.review">Gracias. Tu valoración: {{ t.review.rating }} / 5.</p>
          <form *ngIf="!t.review" (ngSubmit)="submitReview()">
            <h2>¿Cómo fue tu viaje?</h2>
            <label
              >Valoración<select name="rating" aria-label="Valoración" [(ngModel)]="rating">
                <option [ngValue]="0">Elige una puntuación</option>
                <option *ngFor="let n of [1, 2, 3, 4, 5]" [ngValue]="n">{{ n }} estrellas</option>
              </select></label
            >
            <label>Comentario<textarea name="comment" maxlength="1000" [(ngModel)]="comment"></textarea></label>
            <ion-button type="submit" [disabled]="busy || !rating">Enviar valoración</ion-button>
          </form>
        </section>
        <section *ngIf="canCancel">
          <label
            >Motivo de cancelación<input [(ngModel)]="cancellationNote" maxlength="500" placeholder="Indica el motivo"
          /></label>
          <ion-button color="danger" fill="outline" (click)="cancelRide()" [disabled]="busy || !cancellationNote.trim()"
            >Cancelar viaje</ion-button
          >
        </section>
      </ng-container>
      <p><a routerLink="/">Volver a mis reservas</a></p>
    </div></ion-content
  >`,
  styles: [
    `
      /* Hallmark · genre: modern-minimal · macrostructure: Workbench · design-system: design.md · designed-as-app */
      .page {
        max-width: 55rem;
        padding-bottom: var(--space-lg);
      }
      .status {
        padding-block: var(--space-sm) var(--space-md);
        color: var(--color-ink);
        margin-bottom: var(--space-sm);
      }
      .status > span {
        font-size: var(--text-xs);
        color: var(--color-muted);
      }
      .status h1 {
        margin-top: var(--space-xs);
      }
      dl {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2xs);
        margin-block: var(--space-lg);
      }
      dt {
        font-size: var(--text-xs);
        color: var(--color-muted);
        margin-top: var(--space-sm);
      }
      dd {
        margin: 0;
        font-size: var(--text-md);
        overflow-wrap: anywhere;
      }
      .price {
        font-family: var(--font-display);
        font-size: var(--text-2xl);
        font-weight: 750;
        font-variant-numeric: tabular-nums;
      }
      section {
        padding: var(--space-md) 0;
        border-top: 1px solid var(--color-rule);
      }
      h2 {
        margin-top: 0;
      }
      article {
        display: flex;
        gap: var(--space-sm);
        align-items: center;
        flex-wrap: wrap;
        padding-block: var(--space-xs);
      }
      article > span {
        color: var(--color-muted);
        font-size: var(--text-xs);
      }
      label {
        display: flex;
        flex-direction: column;
        gap: var(--space-2xs);
        margin-block: var(--space-sm);
      }
      label input,
      label select,
      label textarea {
        width: 100%;
      }
      app-map-view {
        display: block;
        height: 17.5rem;
        border-radius: var(--radius-card);
        overflow: clip;
      }
      @media (min-width: 40rem) {
        dl {
          grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
          align-items: baseline;
        }
        dt {
          margin: 0;
          padding-block: var(--space-xs);
        }
        dd {
          padding-block: var(--space-xs);
        }
      }
    `
  ]
})
export class RideTrackingPage implements OnInit, OnDestroy {
  private auth = inject(TaxiAuthService);
  private route = inject(ActivatedRoute);
  data: Tracking | null = null;
  loading = true;
  busy = false;
  error = '';
  rating = 0;
  comment = '';
  cancellationNote = '';
  currency = 'CUP';
  private id = '';
  private channel: ReturnType<typeof subscribeToRide> | null = null;
  private fetching = false;
  labels: Record<string, string> = {
    requested: 'Buscando conductor',
    quoted: 'Tienes cotizaciones',
    confirmed: 'Confirmado',
    driver_assigned: 'Chofer asignado',
    arriving: 'Chofer en camino',
    in_progress: 'Viaje en curso',
    completed: 'Viaje completado',
    cancelled: 'Viaje cancelado'
  };
  get origin() {
    const r = this.data?.ride;
    return r?.pickup_lat != null && r.pickup_lng != null
      ? { lat: Number(r.pickup_lat), lng: Number(r.pickup_lng) }
      : null;
  }
  get destination() {
    const r = this.data?.ride;
    return r?.dropoff_lat != null && r.dropoff_lng != null
      ? { lat: Number(r.dropoff_lat), lng: Number(r.dropoff_lng) }
      : null;
  }
  get driverPosition() {
    const d = this.data?.driver;
    return d?.latitude != null && d.longitude != null ? { lat: Number(d.latitude), lng: Number(d.longitude) } : null;
  }
  get canCancel() {
    return !!this.data && ['requested', 'quoted', 'confirmed', 'driver_assigned'].includes(this.data.ride.status);
  }
  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    void this.loadRide();
    this.channel = subscribeToRide(this.auth.client, this.id, () => this.loadRide());
    void this.auth.client
      .from('tenants')
      .select('currency')
      .eq('id', this.auth.tenantId ?? '')
      .single()
      .then(({ data }) => {
        if (data) this.currency = data.currency;
      });
  }
  ngOnDestroy(): void {
    this.channel?.unsubscribe();
  }
  async loadRide(): Promise<void> {
    if (this.fetching) return;
    this.fetching = true;
    try {
      const { data, error } = await this.auth.client.rpc('ride_tracking_details', { ride_id: this.id });
      if (error) throw error;
      this.data = data as Tracking;
      this.error = '';
    } catch (e) {
      this.error =
        e instanceof Error ? e.message : ((e as { message?: string }).message ?? 'No se pudo cargar el viaje.');
    } finally {
      this.loading = false;
      this.fetching = false;
    }
  }
  private async act(work: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      await work();
      await this.loadRide();
    } catch (e) {
      this.error = (e as { message?: string }).message ?? 'No se pudo completar la operación.';
    } finally {
      this.busy = false;
    }
  }
  async acceptQuote(q: Quote): Promise<void> {
    await this.act(async () => {
      const { error } = await this.auth.client.rpc('confirm_ride_quote', { target_quote_id: q.id });
      if (error) throw error;
    });
  }
  async cancelRide(): Promise<void> {
    await this.act(async () => {
      const { error } = await this.auth.client.rpc('transition_ride_state', {
        target_ride_request_id: this.id,
        new_status: 'cancelled',
        event_payload: { cancellation_note: this.cancellationNote.trim() }
      });
      if (error) throw error;
    });
  }
  async submitReview(): Promise<void> {
    if (!this.data || !this.rating) return;
    await this.act(async () => {
      const { error } = await this.auth.client.from('reviews').insert({
        tenant_id: this.data?.ride.tenant_id,
        ride_request_id: this.id,
        driver_id: this.data?.ride.driver_id,
        reviewer_id: this.auth.userId,
        rating: Number(this.rating),
        comment: this.comment.trim() || null
      });
      if (error) throw error;
    });
  }
}
