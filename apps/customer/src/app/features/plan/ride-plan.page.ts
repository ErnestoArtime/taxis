import { Component, inject, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { NgTemplateOutlet } from '@angular/common';
import { TAXI_AUTH_CONFIG, TaxiAuthService } from '@taxi/auth';
import { addressMaxLength, emptyRidePlan, validateRidePlan } from './ride-plan';
import { RidePlanService } from './ride-plan.service';
import {
  mapPoint,
  RutaHabanaClient,
  type CarPreview,
  type MapPlace,
  type MapPoint,
  type PlanStop
} from './ruta-habana';
import { RoutePreviewMapComponent } from './route-preview-map.component';

type StopState = {
  point: MapPlace | null;
  places: MapPlace[];
  message: string;
  busy: boolean;
  timer?: ReturnType<typeof setTimeout>;
  task?: AbortController;
  open: boolean;
};
const initialStop = (): StopState => ({ point: null, places: [], message: '', busy: false, open: false });

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, IonContent, NgTemplateOutlet, RoutePreviewMapComponent],
  template: `
    <ion-content>
      <main class="planner">
        <div class="intro">
          <p class="eyebrow"><span aria-hidden="true">A → B</span> Planificador de viajes</p>
          <h1>Traza tu <br />recorrido.</h1>
          <p class="lede">Elige dónde te recogemos, adónde vas y cuándo necesitas el taxi.</p>
          <a class="account-link" [routerLink]="isCustomer ? '/' : '/login'">
            {{ isCustomer ? 'Mis viajes' : 'Iniciar sesión' }}
          </a>
          <svg class="route-print" viewBox="0 0 480 176" fill="none" aria-hidden="true" focusable="false">
            <g stroke="currentColor" stroke-width="1.5" opacity=".32">
              <path
                d="M-15 41H67l22-22h120l37 37h108l31-31h106M-10 108h67l36-36h115l34 34h117l54-54h76M-20 151h89l47-47h76l40 40h142l47-47h69M65 0v30l53 53v93M154 0v28l53 53v95M284 0v32l-36 36v108M360 0v36l-42 42v98M436 0v43l-63 63v70"
              />
            </g>
            <path
              d="M54 118h53l50-50h70l30 30h56l47-47h63"
              stroke="#1d3434"
              stroke-width="12"
              stroke-linejoin="round"
            />
            <path d="M54 118h53l50-50h70l30 30h56l47-47h63" stroke="#edbc53" stroke-width="6" stroke-linejoin="round" />
            <circle cx="54" cy="118" r="9" fill="#fff" stroke="#203b3a" stroke-width="4" />
            <path d="M414 42h18v18h-18z" fill="#fff" stroke="#203b3a" stroke-width="4" />
          </svg>
        </div>
        <form class="trip-form" (ngSubmit)="continue()">
          <h2 class="form-index">Tu trayecto</h2>
          <div class="stops">
            @for (stop of stops; track stop) {
              <div class="stop-row">
                <span class="stop" [class.stop-destination]="stop === 'destination'" aria-hidden="true">{{
                  stop === 'pickup' ? 'A' : 'B'
                }}</span>
                <div class="stop-field">
                  <label [for]="'plan-' + stop">{{ stop === 'pickup' ? 'Origen' : 'Destino' }}</label>
                  <input
                    [id]="'plan-' + stop"
                    [name]="stop"
                    [(ngModel)]="trip[stop]"
                    (ngModelChange)="onAddressEdit(stop)"
                    (keydown.escape)="close(stop)"
                    [maxLength]="addressMaxLength"
                    [placeholder]="stop === 'pickup' ? 'Dirección o punto de recogida' : 'Dirección o punto de llegada'"
                    autocomplete="off"
                    required
                  />
                  @if (useMaps) {
                    <ng-container [ngTemplateOutlet]="mapSuggestions" [ngTemplateOutletContext]="{ $implicit: stop }" />
                  }
                </div>
              </div>
            }
          </div>
          @if (pilot) {
            <div class="map-opt-in">
              @if (!useMaps) {
                <button type="button" class="text-button" (click)="enableMaps()">Activar sugerencias y mapa</button>
                <p class="hint">Busca calles y esquinas con Rutas Habana. Puedes continuar sin usar el mapa.</p>
              } @else {
                <button type="button" class="text-button" (click)="disableMaps()">Desactivar mapa y sugerencias</button>
              }
            </div>
          }
          <ng-template #mapSuggestions let-stop>
            <div class="stop-tools">
              <button
                type="button"
                class="text-button"
                (click)="search(stop, true)"
                [disabled]="stopState[stop].busy || trip[stop].trim().length < 3"
              >
                Buscar
              </button>
              <button type="button" class="text-button" [attr.aria-pressed]="picking === stop" (click)="pick(stop)">
                {{ picking === stop ? 'Cancelar selección' : 'Elegir en mapa' }}
              </button>
            </div>
            @if (stopState[stop].point?.approximate) {
              <p class="hint">Ubicación aproximada. Ajusta el punto si hace falta.</p>
            }
            @if (stopState[stop].open) {
              <div class="suggestions">
                @if (stopState[stop].busy) {
                  <p role="status">Buscando dirección…</p>
                }
                @if (stopState[stop].message) {
                  <p role="status">{{ stopState[stop].message }}</p>
                }
                @for (place of stopState[stop].places; track $index) {
                  <button class="result" type="button" (click)="select(stop, place)">
                    <span>{{ place.label }}</span>
                    @if (place.approximate && !place.completion) {
                      <small>Punto aproximado</small>
                    }
                    @if (place.detail) {
                      <small>{{ place.detail }}</small>
                    }
                  </button>
                }
                <button type="button" class="text-button" (click)="close(stop)">Cerrar sugerencias</button>
              </div>
            }
          </ng-template>
          @if (useMaps && (picking || stopState.pickup.point || stopState.destination.point)) {
            <section class="preview" aria-label="Vista previa del trayecto">
              <h2>Vista previa en carro</h2>
              @if (picking) {
                <p role="status">Toca el mapa para fijar {{ picking === 'pickup' ? 'el origen' : 'el destino' }}.</p>
              }
              <app-route-preview-map
                [pickup]="stopState.pickup.point"
                [destination]="stopState.destination.point"
                [preview]="preview"
                [picking]="!!picking"
                [class.picking]="!!picking"
                (pointPicked)="usePoint($event)"
              />
              @if (routeStatus) {
                <p class="hint" role="status">{{ routeStatus }}</p>
              }
              @if (preview) {
                <p class="preview-summary">
                  {{ km.format(preview.km) }} km · {{ minutes(preview.seconds) }} min aprox.
                </p>
                <p class="hint">Sin tráfico en tiempo real. No se usa para calcular la tarifa.</p>
              }
            </section>
          }
          <fieldset>
            <legend>¿Cuándo?</legend>
            <div class="when">
              <label
                ><input type="radio" name="timing" value="now" [(ngModel)]="trip.timing" /><span>Ahora</span></label
              >
              <label
                ><input type="radio" name="timing" value="scheduled" [(ngModel)]="trip.timing" /><span
                  >Programar</span
                ></label
              >
            </div>
          </fieldset>
          @if (trip.timing === 'scheduled') {
            <label class="date">
              Fecha y hora de recogida
              <input
                type="datetime-local"
                name="scheduledAt"
                [(ngModel)]="trip.scheduledAt"
                required
                aria-describedby="trip-zone"
              />
            </label>
            <p id="trip-zone" class="hint">Hora de tu dispositivo · {{ timeZone }}</p>
          }
          @if (error) {
            <p class="error" role="alert">{{ error }}</p>
          }
          <button class="primary" type="submit">Continuar <span aria-hidden="true">→</span></button>
          <p class="hint">
            @if (useMaps && (stopState.pickup.point || stopState.destination.point)) {
              La solicitud conserva las direcciones. El trazado y los pines son solo de vista previa.
            }
            {{
              isCustomer
                ? 'No se envía ninguna solicitud todavía.'
                : 'Inicia sesión después, sin volver a escribir el trayecto.'
            }}
          </p>
        </form>
      </main>
    </ion-content>
  `,
  styles: [
    `
      :host {
        --green: var(--color-brand, #0f766e);
        --brand-ink: var(--color-brand-ink, #fff);
        --surface: var(--ion-background-color, #f7f8f3);
        --ink: var(--color-ink, #142520);
        --muted: var(--color-muted, #4f665d);
        --line: var(--color-rule, #cddbd4);
      }
      ion-content {
        --background: var(--surface);
        color: var(--ink);
      }
      .account-link {
        color: var(--ink);
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        font-weight: 650;
        text-underline-offset: 0.2em;
      }
      .planner {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 28rem);
        gap: clamp(2rem, 5vw, 5rem);
        align-items: start;
        max-width: 75rem;
        margin: 0 auto;
        padding: clamp(2rem, 8vw, 6.5rem) clamp(1rem, 5vw, 4rem) 3rem;
      }
      .intro {
        padding-top: 0.75rem;
      }
      .eyebrow,
      .form-index {
        color: var(--muted);
        margin: 0 0 1rem;
        font-size: 0.85rem;
        font-weight: 650;
        letter-spacing: 0.065em;
      }
      h1 {
        font-size: clamp(2.45rem, 5.6vw, 4.9rem);
        line-height: 0.99;
        letter-spacing: -0.06em;
        margin: 0;
        font-weight: 760;
      }
      .lede {
        color: var(--muted);
        font-size: clamp(0.95rem, 2vw, 1.15rem);
        max-width: 32ch;
        margin: 0.95rem 0 0;
        line-height: 1.45;
      }
      .trip-form {
        padding: clamp(1rem, 3vw, 1.75rem);
        border: 1px solid var(--line);
        border-radius: 1rem;
        background: var(--color-surface, #fff);
      }
      .stops {
        position: relative;
        display: grid;
        gap: 0.75rem;
      }
      .stops::before {
        content: '';
        position: absolute;
        top: 1rem;
        bottom: 3.1rem;
        left: 13px;
        border-left: 1px dashed #78978b;
        pointer-events: none;
      }
      .stop-row {
        display: grid;
        grid-template-columns: 28px minmax(0, 1fr);
        align-items: start;
        gap: 0.7rem;
        position: relative;
      }
      .stop {
        border-radius: 50%;
        border: 1px solid #8ba498;
        width: 28px;
        min-height: 28px;
        background: #edf5ef;
        display: grid;
        place-items: center;
        font-size: 0.875rem;
        font-weight: 750;
      }
      .stop-destination {
        background: var(--green);
        color: var(--brand-ink);
        border-color: var(--green);
      }
      label,
      legend {
        font-weight: 650;
        font-size: 0.95rem;
      }
      .stops input,
      .date input {
        color: var(--ink);
        font: inherit;
        font-size: 1rem;
        font-weight: 400;
        display: block;
        min-height: 44px;
        margin-top: 0.2rem;
        width: 100%;
        min-width: 0;
        border: 1px solid #8fa69b;
        background: white;
        border-radius: 0.5rem;
        padding: 0.6rem 0.7rem;
      }
      .stop-field {
        min-width: 0;
      }
      .map-opt-in {
        margin-bottom: 0.6rem;
      }
      .text-button {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0 0.1rem;
        background: transparent;
        color: var(--green);
        text-decoration: underline;
        text-underline-offset: 0.2em;
        font: inherit;
        font-size: 0.86rem;
        cursor: pointer;
      }
      .text-button:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .stop-tools {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        column-gap: 0.85rem;
      }
      .suggestions {
        border: 1px solid var(--line);
        background: var(--color-surface, #fff);
        border-radius: 0.5rem;
        padding: 0.35rem 0.5rem;
        color: var(--ink);
      }
      .suggestions p,
      .preview p {
        margin: 0.4rem 0;
        overflow-wrap: anywhere;
      }
      .result {
        padding: 0.55rem 0.35rem;
        width: 100%;
        min-height: 44px;
        border-bottom: 1px solid var(--line);
        display: block;
        text-align: left;
        background: transparent;
        color: inherit;
        font: inherit;
        overflow-wrap: anywhere;
        cursor: pointer;
      }
      .result:hover {
        background: #e9f4ef;
      }
      .result small {
        display: block;
        color: var(--muted);
        margin-top: 0.2rem;
      }
      .preview {
        margin-top: 0.85rem;
        padding: 0.7rem;
        border: 1px solid var(--line);
        border-radius: 0.65rem;
      }
      .preview h2 {
        margin: 0 0 0.55rem;
        font-size: 1rem;
      }
      .preview-summary {
        font-weight: 700;
      }
      fieldset {
        margin: 1rem 0 0.65rem;
        padding: 0;
        border: 0;
        min-width: 0;
      }
      legend {
        padding: 0;
        margin-bottom: 0.35rem;
      }
      .when {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.45rem;
      }
      .when label {
        display: flex;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        border: 1px solid var(--line);
        border-radius: 0.5rem;
        cursor: pointer;
      }
      .when label:has(input:checked) {
        background: #edf5ef;
        border-color: var(--green);
      }
      .when input {
        accent-color: var(--green);
        margin: 0;
      }
      .date {
        display: block;
        margin-top: 0.75rem;
      }
      .primary {
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: var(--brand-ink);
        background: var(--green);
        width: 100%;
        min-height: 48px;
        border-radius: 0.5rem;
        padding: 0.55rem 1rem;
        margin-top: 0.8rem;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .primary:hover {
        filter: brightness(0.94);
      }
      :is(input, button, a):focus-visible {
        outline: 2px solid var(--green);
        outline-offset: 3px;
      }
      .hint,
      .error {
        margin: 0.5rem 0 0;
        font-size: 0.86rem;
        line-height: 1.35;
        color: var(--muted);
      }
      .error {
        color: #9a2b1c;
      }
      .planner {
        max-width: 75rem;
        gap: clamp(1.75rem, 4vw, 4.5rem);
        grid-template-columns: minmax(0, 1fr) minmax(0, 31rem);
        padding-top: clamp(1.5rem, 5vw, 4rem);
      }
      .intro {
        min-width: 0;
        padding: clamp(1.5rem, 3.2vw, 3rem);
        border-radius: 0.55rem;
        background: #163534;
        color: #faf9ef;
        position: relative;
        overflow: hidden;
      }
      .eyebrow {
        color: #d7e5dc;
        display: flex;
        align-items: center;
        gap: 0.7rem;
        font:
          650 0.76rem/1.4 ui-monospace,
          monospace;
        letter-spacing: 0.04em;
      }
      .eyebrow span {
        background: #edbc53;
        color: #20332e;
        padding: 0.3rem 0.45rem;
        border-radius: 0.15rem;
      }
      .intro h1 {
        font-size: clamp(3.4rem, 5.4vw, 5rem);
        margin-block: 1.5rem 1rem;
        color: inherit;
      }
      .intro .lede {
        color: #d8e6de;
        font-size: 1.08rem;
      }
      .intro .account-link {
        color: #fff;
        text-decoration-color: #edbc53;
      }
      .intro .account-link:focus-visible {
        outline-color: #edbc53;
      }
      .route-print {
        display: block;
        width: calc(100% + 2rem);
        height: auto;
        margin: 1rem -1rem -1rem;
        color: #b7cebd;
      }
      .trip-form {
        border-radius: 0.55rem;
        border-top: 4px solid var(--green);
      }
      .map-opt-in {
        margin: 0.8rem 0 0.65rem 2.4rem;
      }
      .map-opt-in .text-button {
        border: 0;
        padding: 0 0.25rem;
        text-align: start;
        white-space: normal;
      }
      .map-opt-in .hint {
        margin-top: 0;
      }
      .form-index {
        font: 750 1.65rem/1.15 var(--font-display);
        letter-spacing: -0.035em;
        margin-bottom: 1.25rem;
        color: var(--ink);
      }
      .stop-destination {
        border-radius: 0.28rem;
      }
      @media (max-width: 740px) {
        .planner .intro {
          padding: 1rem 1.15rem;
        }
        .intro h1 {
          font-size: 2.15rem;
          margin: 0.6rem 0 0.35rem;
        }
        .intro h1 br {
          display: none;
        }
        .intro h1 br::after {
          content: ' ';
        }
        .intro .lede {
          font-size: 0.94rem;
          max-width: 36ch;
          margin: 0;
        }
        .route-print {
          display: none;
        }
      }
      @media (max-width: 740px) {
        .planner {
          grid-template-columns: 1fr;
          gap: 1.1rem;
          max-width: 36rem;
          padding-top: 1.15rem;
        }
        .intro {
          padding-top: 0;
        }
        .eyebrow,
        .form-index {
          margin-bottom: 0.55rem;
        }
        .lede {
          margin-top: 0.65rem;
        }
      }
    `
  ]
})
export class RidePlanPage implements OnDestroy {
  private readonly auth = inject(TaxiAuthService);
  private readonly router = inject(Router);
  private readonly drafts = inject(RidePlanService);

  private readonly tenant = inject(TAXI_AUTH_CONFIG).tenantSlug;
  private readonly ruta = new RutaHabanaClient();
  pilot = false;
  private pilotCheck?: AbortController;
  readonly stops = ['pickup', 'destination'] as const;
  readonly km = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
  useMaps = false;
  stopState: Record<PlanStop, StopState> = { pickup: initialStop(), destination: initialStop() };
  picking: PlanStop | null = null;
  routeStatus = '';
  preview: CarPreview | null = null;
  private routeTask?: AbortController;

  readonly addressMaxLength = addressMaxLength;
  readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  trip = emptyRidePlan();
  error = '';

  get isCustomer(): boolean {
    return this.auth.userRole === 'customer';
  }

  ionViewWillEnter(): void {
    this.trip = this.drafts.read() ?? emptyRidePlan();
    this.error = '';
    this.pilot = false;
    this.pilotCheck?.abort();
    const task = (this.pilotCheck = new AbortController());
    void this.ruta.pilotAgency(AbortSignal.any([task.signal, AbortSignal.timeout(2500)])).then(agency => {
      if (!task.signal.aborted) this.pilot = agency === this.tenant;
    });
  }

  ionViewWillLeave(): void {
    this.pilotCheck?.abort();
    this.disableMaps();
  }
  ngOnDestroy(): void {
    this.pilotCheck?.abort();
    this.disableMaps();
  }

  enableMaps(): void {
    if (!this.pilot) return;
    this.useMaps = true;
    for (const stop of this.stops) if (this.trip[stop].trim().length >= 3) this.onAddressEdit(stop);
  }

  disableMaps(): void {
    this.useMaps = false;
    this.picking = null;
    for (const stop of this.stops) this.reset(stop);
    this.updateRoute();
  }

  minutes(seconds: number): number {
    return Math.max(1, Math.round(seconds / 60));
  }

  private reset(stop: PlanStop, keepPoint = false): StopState {
    const old = this.stopState[stop];
    clearTimeout(old.timer);
    old.task?.abort();
    const state = initialStop();
    if (keepPoint) state.point = old.point;
    this.stopState[stop] = state;
    return state;
  }

  close(stop: PlanStop): void {
    this.reset(stop, true);
  }

  onAddressEdit(stop: PlanStop): void {
    const state = this.reset(stop);
    this.picking = null;
    this.updateRoute();
    const q = this.trip[stop].trim();
    if (this.useMaps && q.length >= 3 && q.length <= 100) {
      state.timer = setTimeout(() => {
        if (this.stopState[stop] === state) void this.search(stop, false);
      }, 380);
    }
  }

  async search(stop: PlanStop, exact: boolean): Promise<void> {
    if (!this.useMaps || this.trip[stop].trim().length < 3) return;
    const state = this.reset(stop, true);
    const task = (state.task = new AbortController());
    state.open = true;
    state.busy = true;
    try {
      const result = await this.ruta.search(
        this.trip[stop],
        stop,
        exact,
        AbortSignal.any([task.signal, AbortSignal.timeout(9000)])
      );
      if (this.stopState[stop] !== state) return;
      state.places = result.places;
      state.message =
        result.hint ||
        (result.places.length
          ? ''
          : exact
            ? 'No se encontró la dirección. Prueba con una esquina o elige el punto en el mapa.'
            : 'Sin sugerencias por ahora. Prueba «Buscar» o elige el punto en el mapa.');
    } catch {
      if (this.stopState[stop] === state)
        state.message = 'No se pudo consultar Rutas Habana. Puedes escribir la dirección.';
    } finally {
      state.busy = false;
    }
  }

  select(stop: PlanStop, place: MapPlace): void {
    if (place.completion) {
      this.onAddressEdit(stop);
      this.trip[stop] = place.completion;
      void this.search(stop, true);
      return;
    }
    const state = this.reset(stop);
    state.point = place;
    this.trip[stop] = place.label;
    this.picking = null;
    this.updateRoute();
  }

  pick(stop: PlanStop): void {
    this.close(stop);
    this.picking = this.picking === stop ? null : stop;
  }

  async usePoint(value: MapPoint): Promise<void> {
    const stop = this.picking;
    if (!stop || !this.useMaps) return;
    const point = mapPoint(Number(value.lat.toFixed(6)), Number(value.lng.toFixed(6)));
    if (!point) {
      this.routeStatus = 'Elige un punto dentro de la cobertura de Cuba.';
      return;
    }
    const label = `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
    this.select(stop, { ...point, label, approximate: false });
    const state = this.stopState[stop];
    const task = (state.task = new AbortController());
    try {
      const address = await this.ruta.reverse(point, AbortSignal.any([task.signal, AbortSignal.timeout(5000)]));
      if (this.stopState[stop] === state && address) {
        this.trip[stop] = address;
        if (state.point) state.point.label = address;
      }
    } catch {
      // The selected coordinates are the fallback; do not invent a house number.
    }
  }

  private updateRoute(): void {
    this.routeTask?.abort();
    this.routeTask = undefined;
    this.preview = null;
    this.routeStatus = '';
    const a = this.stopState.pickup.point;
    const b = this.stopState.destination.point;
    if (!this.useMaps || !a || !b) return;
    const task = (this.routeTask = new AbortController());
    this.routeStatus = 'Trazando ruta…';
    void this.ruta.carRoute(a, b, AbortSignal.any([task.signal, AbortSignal.timeout(14500)])).then(
      preview => {
        if (this.routeTask !== task) return;
        this.preview = preview;
        this.routeStatus = preview ? '' : 'No hay un trazado vial disponible para estos puntos.';
      },
      () => {
        if (this.routeTask === task)
          this.routeStatus = 'No se pudo trazar la ruta. Hacer la solicitud sigue siendo posible.';
      }
    );
  }

  async continue(): Promise<void> {
    this.error = validateRidePlan(this.trip) ?? '';
    if (this.error) return;

    if (this.auth.userId && !this.isCustomer) {
      await this.router.navigateByUrl('/unauthorized');
      return;
    }

    this.drafts.save(this.trip);
    await this.router.navigate([this.isCustomer ? '/booking/new' : '/login'], {
      queryParams: { continue: 'viaje' }
    });
  }
}
