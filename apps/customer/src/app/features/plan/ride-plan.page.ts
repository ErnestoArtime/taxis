import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { TaxiAuthService } from '@taxi/auth';
import { addressMaxLength, emptyRidePlan, validateRidePlan } from './ride-plan';
import { RidePlanService } from './ride-plan.service';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, IonContent],
  template: `
    <ion-content>
      <main class="planner">
        <div class="intro">
          <p class="eyebrow">Planifica tu viaje</p>
          <h1>¿De dónde sales?<br />¿Adónde vas?</h1>
          <p class="lede">Prepara el trayecto y revisa los datos antes de solicitar tu taxi.</p>
          <a class="account-link" [routerLink]="isCustomer ? '/' : '/login'">
            {{ isCustomer ? 'Mis viajes' : 'Iniciar sesión' }}
          </a>
        </div>
        <form class="trip-form" (ngSubmit)="continue()">
          <p class="form-index">TU TRAYECTO</p>
          <div class="stops">
            <label>
              <span class="stop" aria-hidden="true">A</span>
              <span
                >Origen<input
                  name="pickup"
                  [(ngModel)]="trip.pickup"
                  [maxLength]="addressMaxLength"
                  placeholder="Dirección o punto de recogida"
                  autocomplete="off"
                  required
              /></span>
            </label>
            <label>
              <span class="stop stop-destination" aria-hidden="true">B</span>
              <span
                >Destino<input
                  name="destination"
                  [(ngModel)]="trip.destination"
                  [maxLength]="addressMaxLength"
                  placeholder="Dirección o punto de llegada"
                  autocomplete="off"
                  required
              /></span>
            </label>
          </div>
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
      .stops label {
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
export class RidePlanPage {
  private readonly auth = inject(TaxiAuthService);
  private readonly router = inject(Router);
  private readonly drafts = inject(RidePlanService);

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
