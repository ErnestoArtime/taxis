import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NgIf, NgFor } from '@angular/common';
import {
  IonButton,
  IonContent,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSelect,
  IonSelectOption
} from '@ionic/angular/standalone';
import { ToastController } from '@ionic/angular/standalone';
import { TAXI_AUTH_CONFIG, TaxiAuthService } from '@taxi/auth';
import { BookingsRepository, PricingRepository, TenantsRepository } from '@taxi/supabase';
import { NominatimMapProvider, Place } from '@taxi/maps';
import type { PriceEstimate } from '@taxi/domain';
import { AddressAutocompleteComponent } from '../../shared/address-autocomplete/address-autocomplete.component';
import { RidePlanService } from '../plan/ride-plan.service';

@Component({
  standalone: true,
  imports: [
    FormsModule,
    NgIf,
    NgFor,
    IonButton,
    IonContent,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonSelect,
    IonSelectOption,
    AddressAutocompleteComponent
  ],
  template: `
    <ion-content class="ion-padding">
      <header class="booking-title">
        <span class="desk-label">Reserva / Revisión</span>
        <h1>Revisa tu viaje</h1>
      </header>
      <p>Indica dónde te recogemos y a dónde vamos. Puedes añadir una referencia para el conductor.</p>
      @if (planNotice) {
        <p role="status">{{ planNotice }}</p>
      }
      <div class="booking-layout">
        <div class="booking-fields">
          <section class="booking-section">
            <h2>Recorrido</h2>
            <ion-list>
              <app-address-autocomplete
                label="Origen"
                [selectedAddress]="pickupAddress"
                placeholder="Dirección de recogida"
                (addressChanged)="pickupAddress = $event; pickupPlace = null; invalidateEstimate()"
                (placeSelected)="onPickupSelected($event)"
              ></app-address-autocomplete>
              <ion-item *ngIf="formErrors.pickupAddress">
                <ion-note color="danger">{{ formErrors.pickupAddress }}</ion-note>
              </ion-item>
              <app-address-autocomplete
                label="Destino"
                [selectedAddress]="dropoffAddress"
                placeholder="Dirección de destino"
                (addressChanged)="dropoffAddress = $event; dropoffPlace = null; invalidateEstimate()"
                (placeSelected)="onDropoffSelected($event)"
              ></app-address-autocomplete>
            </ion-list>
          </section>
          <section class="booking-section">
            <h2>Detalles del viaje</h2>
            <ion-list class="booking-options">
              <ion-item>
                <ion-input
                  label="Fecha y hora"
                  labelPlacement="stacked"
                  type="datetime-local"
                  [(ngModel)]="pickupAt"
                  (ionChange)="invalidateEstimate()"
                ></ion-input>
              </ion-item>
              <ion-item>
                <ion-input
                  label="Pasajeros"
                  labelPlacement="stacked"
                  type="number"
                  [(ngModel)]="passengerCount"
                  min="1"
                ></ion-input>
              </ion-item>
              <ion-item>
                <ion-select
                  label="Tipo de vehículo"
                  labelPlacement="stacked"
                  [(ngModel)]="vehicleClassId"
                  (ionChange)="estimatePrice()"
                >
                  <ion-select-option *ngFor="let vc of vehicleClasses" [value]="vc.id">
                    {{ vc.name }} ({{ vc.seats }} asientos)
                  </ion-select-option>
                </ion-select>
              </ion-item>
            </ion-list>
          </section>
          <details class="booking-estimate-inputs">
            <summary>Ajustar distancia y duración</summary>
            <p class="muted">Si no hay una ruta calculada, indica una aproximación para el estimado.</p>
            <ion-list class="booking-options">
              <ion-item>
                <ion-input
                  label="Distancia aprox. (km)"
                  labelPlacement="stacked"
                  type="number"
                  [(ngModel)]="distanceKm"
                  (ionChange)="estimatePrice()"
                  placeholder="0"
                ></ion-input>
              </ion-item>
              <ion-item>
                <ion-input
                  label="Duración aprox. (min)"
                  labelPlacement="stacked"
                  type="number"
                  [(ngModel)]="durationMin"
                  (ionChange)="estimatePrice()"
                  placeholder="0"
                ></ion-input>
              </ion-item>
            </ion-list>
          </details>
          <ion-button fill="outline" (click)="useCurrentLocation()" [disabled]="locating">Usar mi ubicación</ion-button>
          <p *ngIf="pickupPlace">
            Punto de recogida GPS confirmado. Añade una referencia en la dirección si hace falta.
          </p>
        </div>
        <aside class="booking-summary">
          <h2>Resumen de reserva</h2>
          <dl class="review-stops">
            <div>
              <dt><b aria-hidden="true">A</b> Origen</dt>
              <dd>{{ pickupAddress || 'Pendiente de indicar' }}</dd>
            </div>
            <div>
              <dt><b aria-hidden="true">B</b> Destino</dt>
              <dd>{{ dropoffAddress || 'A convenir' }}</dd>
            </div>
          </dl>
          <section class="estimate" *ngIf="estimate">
            <ion-label>
              <h2>Estimado</h2>
              <p *ngFor="let item of estimate.breakdown">{{ item.label }}: {{ estimate.currency }} {{ item.amount }}</p>
            </ion-label>
            <strong>{{ estimate.currency }} {{ estimate.subtotal }}</strong>
          </section>

          <p *ngIf="!estimate" class="muted">El estimado aparecerá cuando indiques los detalles del viaje.</p>
          <ion-note>La tarifa final puede ser confirmada por el operador o por cotización del chofer.</ion-note>
          @if (planNotice) {
            <ion-button fill="outline" (click)="editDraft()" [disabled]="loading">Volver al planificador</ion-button>
          }
          <ion-note *ngIf="error" color="danger">{{ error }}</ion-note>
          <ion-button expand="block" (click)="createBooking()" [disabled]="loading || !pickupAddress">
            {{ loading ? 'Creando…' : 'Solicitar reserva' }}
          </ion-button>
        </aside>
      </div></ion-content
    >
  `,
  styles: [
    `
      /* Hallmark · genre: modern-minimal · macrostructure: Workbench · design-system: design.md · designed-as-app */
      h1 + p {
        max-width: 58ch;
        color: var(--color-muted);
      }
      .booking-layout {
        display: grid;
        gap: var(--space-lg);
        margin-top: var(--space-lg);
      }
      .booking-fields,
      .booking-summary {
        min-width: 0;
      }
      .booking-section > h2 {
        margin: 0 0 var(--space-sm);
      }
      .booking-section {
        margin-bottom: var(--space-lg);
      }
      .booking-section ion-list {
        margin: 0;
      }
      .booking-options {
        display: grid;
        gap: var(--space-2xs);
        grid-template-columns: minmax(0, 1fr);
      }
      .booking-estimate-inputs {
        margin-bottom: var(--space-sm);
        border-block: 1px solid var(--color-rule);
      }
      .booking-summary {
        background: var(--color-surface);
        padding: var(--space-md);
        border: 1px solid var(--color-rule);
        border-radius: var(--radius-card);
        align-self: start;
      }
      .booking-summary h2 {
        margin: 0;
      }
      .booking-summary p {
        font-size: var(--text-xs);
      }
      .estimate {
        padding-block: var(--space-sm);
        border-block: 1px solid var(--color-rule);
        margin-block: var(--space-md);
      }
      .estimate strong {
        display: block;
        font-family: var(--font-display);
        font-size: var(--text-2xl);
        color: var(--color-accent);
        font-variant-numeric: tabular-nums;
        margin-top: var(--space-sm);
      }
      @media (min-width: 40rem) {
        .booking-options {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @media (min-width: 70rem) {
        .booking-layout {
          grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
        }
      }
    `
  ]
})
export class NewBookingPage implements OnInit {
  private auth = inject(TaxiAuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private drafts = inject(RidePlanService);
  private tenantConfig = inject(TAXI_AUTH_CONFIG);
  private tenantsRepo = inject(TenantsRepository);
  private bookingsRepo = inject(BookingsRepository);
  private pricingRepo = inject(PricingRepository);
  private toastCtrl = inject(ToastController);
  private mapsProvider = new NominatimMapProvider();

  pickupAddress = '';
  dropoffAddress = '';
  pickupPlace: Place | null = null;
  dropoffPlace: Place | null = null;
  pickupAt = '';
  passengerCount = 1;
  vehicleClassId = '';
  distanceKm: number | null = null;
  durationMin: number | null = null;
  vehicleClasses: Array<{ id: string; name: string; seats: number }> = [];
  estimate: PriceEstimate | null = null;
  loading = false;
  locating = false;
  error = '';
  formErrors: { pickupAddress?: string; dropoffAddress?: string; pickupAt?: string } = {};
  private requestKey = crypto.randomUUID();
  private estimateSequence = 0;
  planNotice = '';
  private planRestored = false;
  private viewActive = false;

  useCurrentLocation(): void {
    if (!navigator.geolocation) {
      this.error = 'Este navegador no permite geolocalización.';
      return;
    }
    this.locating = true;
    navigator.geolocation.getCurrentPosition(
      position => {
        const coordinates = { lat: position.coords.latitude, lng: position.coords.longitude };
        if (!this.pickupAddress.trim())
          this.pickupAddress = 'Ubicación GPS (' + coordinates.lat.toFixed(5) + ', ' + coordinates.lng.toFixed(5) + ')';
        this.pickupPlace = { address: this.pickupAddress, coordinates };
        this.locating = false;
        void this.estimatePrice();
      },
      () => {
        this.locating = false;
        this.error = 'No se pudo obtener la ubicación. Permite el acceso o escribe la dirección manualmente.';
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  }

  ngOnInit(): void {
    void this.loadVehicleClasses();
  }

  ionViewWillEnter(): void {
    this.viewActive = true;
    if (this.route.snapshot.queryParamMap.get('continue') === 'viaje') void this.restoreDraft();
  }

  ionViewWillLeave(): void {
    this.viewActive = false;
    this.invalidateEstimate();
  }

  async editDraft(): Promise<void> {
    if (this.loading) return;
    if (this.planRestored && this.auth.userRole === 'customer') {
      this.drafts.save({
        pickup: this.pickupAddress,
        destination: this.dropoffAddress,
        timing: this.pickupAt ? 'scheduled' : 'now',
        scheduledAt: this.pickupAt
      });
    }
    await this.router.navigateByUrl('/plan');
  }

  private async restoreDraft(): Promise<void> {
    const { userId, tenantId, userRole } = this.auth;
    const plan = this.drafts.read();
    if (!plan || !userId || !tenantId || userRole !== 'customer') return;
    const fieldsBeforeLookup = this.estimateKey();
    if (!this.drafts.ownedByActiveCustomer) {
      try {
        const { data, error } = await this.tenantsRepo.getBrandingBySlug(this.tenantConfig.tenantSlug);
        if (error || !data || data['tenant_id'] !== tenantId) {
          this.planNotice =
            'No se pudo confirmar que el trayecto pertenezca a tu agencia. Revisa la agencia y vuelve al planificador.';
          return;
        }
      } catch {
        this.planNotice = 'No se pudo verificar la agencia del trayecto. Vuelve al planificador para retomarlo.';
        return;
      }
    }
    if (
      !this.viewActive ||
      this.auth.userId !== userId ||
      this.auth.tenantId !== tenantId ||
      this.auth.userRole !== 'customer' ||
      this.loading ||
      fieldsBeforeLookup !== this.estimateKey()
    )
      return;
    const selected = this.drafts.take();
    if (!selected) return;
    this.pickupPlace = null;
    this.dropoffPlace = null;
    this.distanceKm = null;
    this.durationMin = null;
    this.invalidateEstimate();
    this.pickupAddress = selected.pickup;
    this.dropoffAddress = selected.destination;
    this.pickupAt = selected.timing === 'scheduled' ? selected.scheduledAt : '';
    this.planRestored = true;
    this.planNotice =
      this.pickupAt && new Date(this.pickupAt).getTime() <= Date.now()
        ? 'La hora prevista ya pasó. Elige una nueva hora antes de solicitar el taxi.'
        : 'Trayecto recuperado. Confirma origen, destino y hora antes de solicitar.';
  }

  invalidateEstimate(): void {
    this.estimateSequence++;
    this.estimate = null;
  }

  private estimateKey(): string {
    return JSON.stringify([
      this.auth.userId,
      this.auth.tenantId,
      this.pickupAddress,
      this.dropoffAddress,
      this.pickupPlace?.coordinates,
      this.dropoffPlace?.coordinates,
      this.pickupAt,
      this.passengerCount,
      this.vehicleClassId,
      this.distanceKm,
      this.durationMin
    ]);
  }

  private async loadVehicleClasses(): Promise<void> {
    try {
      const tenantId = this.auth.tenantId;
      if (!tenantId) {
        return;
      }
      const { data } = await this.pricingRepo.listVehicleClasses(tenantId);
      if (data && this.auth.tenantId === tenantId) {
        this.vehicleClasses = data.map((vc: Record<string, unknown>) => ({
          id: vc['id'] as string,
          name: vc['name'] as string,
          seats: vc['seats'] as number
        }));
      }
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Error al cargar las clases de vehiculo';
    }
  }

  onPickupSelected(place: Place): void {
    this.pickupPlace = place;
    this.pickupAddress = place.address;
    this.formErrors.pickupAddress = '';
    void this.estimatePrice();
  }

  onDropoffSelected(place: Place): void {
    this.dropoffPlace = place;
    this.dropoffAddress = place.address;
    this.formErrors.dropoffAddress = '';
    void this.estimatePrice();
  }

  async estimatePrice(): Promise<void> {
    const tenantId = this.auth.tenantId;
    this.invalidateEstimate();
    const sequence = this.estimateSequence;
    const key = this.estimateKey();
    if (!this.auth.userId || !tenantId || !this.pickupAddress) {
      return;
    }

    try {
      const { data, error } = await this.pricingRepo.estimate({
        tenantId,
        vehicleClassId: this.vehicleClassId || undefined,
        distanceKm: this.distanceKm ?? undefined,
        durationMinutes: this.durationMin == null ? undefined : Math.ceil(Number(this.durationMin)),
        pickupAt: this.pickupAt ? new Date(this.pickupAt).toISOString() : new Date().toISOString()
      });
      if (sequence !== this.estimateSequence || key !== this.estimateKey()) return;
      if (error) throw error;
      if (data) this.estimate = data as PriceEstimate;
    } catch (err) {
      if (sequence !== this.estimateSequence || key !== this.estimateKey()) return;
      const toast = await this.toastCtrl.create({
        message: err instanceof Error ? err.message : 'Error al estimar el precio',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    }
  }

  async createBooking(): Promise<void> {
    if (this.loading) return;
    const userId = this.auth.userId;
    const tenantId = this.auth.tenantId;
    if (!userId || !tenantId) {
      return;
    }

    this.formErrors = {};
    if (!this.pickupAddress.trim()) {
      this.formErrors.pickupAddress = 'La direccion de recogida es obligatoria';
      return;
    }
    if (
      !Number.isInteger(Number(this.passengerCount)) ||
      Number(this.passengerCount) < 1 ||
      Number(this.passengerCount) > 20
    ) {
      this.error = 'Indica entre 1 y 20 pasajeros.';
      return;
    }
    if (
      this.pickupAt &&
      (isNaN(new Date(this.pickupAt).getTime()) || new Date(this.pickupAt).getTime() < Date.now() - 60000)
    ) {
      this.error = 'La fecha de recogida debe ser futura.';
      return;
    }
    const vehicle = this.vehicleClasses.find(v => v.id === this.vehicleClassId);
    if (vehicle && Number(this.passengerCount) > vehicle.seats) {
      this.error = 'La clase elegida no tiene suficientes asientos.';
      return;
    }

    this.loading = true;
    this.error = '';
    const reviewed = this.estimateKey();

    try {
      const pickupLat = this.pickupPlace?.coordinates.lat;
      const pickupLng = this.pickupPlace?.coordinates.lng;
      const dropoffLat = this.dropoffPlace?.coordinates.lat;
      const dropoffLng = this.dropoffPlace?.coordinates.lng;

      let distanceKm = this.distanceKm ?? undefined;
      let durationMin = this.durationMin ?? undefined;

      if (!distanceKm && this.pickupPlace && this.dropoffPlace) {
        distanceKm = await this.mapsProvider.getDistanceKm(this.pickupPlace.coordinates, this.dropoffPlace.coordinates);
        durationMin = await this.mapsProvider.getDurationMinutes(
          this.pickupPlace.coordinates,
          this.dropoffPlace.coordinates
        );
      }

      if (reviewed !== this.estimateKey() || this.auth.userRole !== 'customer') {
        this.loading = false;
        this.error = 'El trayecto o la cuenta cambió. Revisa los datos antes de solicitar.';
        return;
      }
      const { data, error } = await this.bookingsRepo.createRequest({
        requestKey: this.requestKey,
        tenantId,
        customerId: userId,
        vehicleClassId: this.vehicleClassId || undefined,
        pickupAddress: this.pickupAddress,
        dropoffAddress: this.dropoffAddress || undefined,
        pickupAt: this.pickupAt ? new Date(this.pickupAt).toISOString() : new Date().toISOString(),
        passengerCount: Number(this.passengerCount),
        estimatedDistanceKm: distanceKm,
        estimatedDurationMinutes: durationMin,
        pickupLat,
        pickupLng,
        dropoffLat,
        dropoffLng,
        notes: `${this.pickupAddress} → ${this.dropoffAddress || 'Sin destino'}`
      });

      this.loading = false;

      if (error) {
        this.error = error.message;
        const toast = await this.toastCtrl.create({
          message: error.message,
          duration: 3000,
          color: 'danger'
        });
        await toast.present();
        return;
      }

      if (data) {
        this.requestKey = crypto.randomUUID();
        const toast = await this.toastCtrl.create({
          message: 'Reserva creada exitosamente',
          duration: 2000,
          color: 'success'
        });
        await toast.present();
        this.router.navigateByUrl(`/rides/${data['id']}`);
      }
    } catch (err) {
      this.loading = false;
      this.error = err instanceof Error ? err.message : 'Error al crear la reserva';
      const toast = await this.toastCtrl.create({
        message: this.error,
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    }
  }
}
