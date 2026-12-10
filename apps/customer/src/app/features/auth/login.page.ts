import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NgIf } from '@angular/common';
import { IonButton, IonContent, IonInput, IonItem, IonNote } from '@ionic/angular/standalone';
import { TaxiAuthService } from '@taxi/auth';
import { RidePlanService } from '../plan/ride-plan.service';

@Component({
  standalone: true,
  imports: [NgIf, FormsModule, RouterLink, IonButton, IonContent, IonInput, IonItem, IonNote],
  template: `
    <ion-content class="ion-padding auth-content">
      <div class="auth-layout">
        <section class="auth-intro">
          <span class="auth-role">Para tus viajes</span>
          <h1>Tu próximo viaje empieza aquí.</h1>
          <p>Reserva, elige una cotización y sigue tu taxi desde un mismo lugar.</p>
        </section>
        <section class="auth-form">
          <h2>Iniciar sesión</h2>
          <p class="form-description">Accede a tus reservas y continúa tu viaje.</p>
          @if (continueRide) {
            <p class="form-description">Guardamos tu trayecto para que lo revises al entrar.</p>
          }
          <form (ngSubmit)="login()" novalidate [attr.aria-busy]="loading">
            <ion-item lines="none"
              ><ion-input
                label="Correo electrónico"
                labelPlacement="stacked"
                type="email"
                name="email"
                autocomplete="username"
                inputmode="email"
                [(ngModel)]="email"
                required
                aria-describedby="login-error"
                [attr.aria-invalid]="error ? 'true' : null"
              ></ion-input
            ></ion-item>
            <ion-item lines="none"
              ><ion-input
                label="Contraseña"
                labelPlacement="stacked"
                type="password"
                name="password"
                autocomplete="current-password"
                [(ngModel)]="password"
                required
                aria-describedby="login-error"
                [attr.aria-invalid]="error ? 'true' : null"
              ></ion-input
            ></ion-item>
            <div class="form-feedback" aria-live="polite">
              <ion-note id="login-error" *ngIf="error" color="danger" role="alert">{{ error }}</ion-note>
            </div>
            <ion-button expand="block" type="submit" [disabled]="loading" [attr.aria-busy]="loading">{{
              loading ? 'Entrando…' : 'Entrar'
            }}</ion-button>
          </form>
          <p class="register-link">
            ¿Aún no tienes cuenta?
            <a routerLink="/register" [queryParams]="continueRide ? { continue: 'viaje' } : {}">Crear cuenta</a>
          </p>
          <p class="auth-footnote">Tu agencia, tus reservas. Sin llamadas para consultar cada cambio.</p>
        </section>
      </div>
    </ion-content>
  `
})
export class LoginPage {
  private auth = inject(TaxiAuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private drafts = inject(RidePlanService);

  get continueRide(): boolean {
    return this.route.snapshot.queryParamMap.get('continue') === 'viaje' && !!this.drafts.read();
  }

  email = '';
  password = '';
  error = '';
  loading = false;

  async login(): Promise<void> {
    this.loading = true;
    this.error = '';
    const result = await this.auth.signInWithEmail(this.email, this.password);
    this.loading = false;

    if (result.error) {
      this.error = result.error;
      return;
    }

    const role = this.auth.userRole;
    if (role === 'customer') {
      if (this.continueRide) {
        await this.router.navigate(['/booking/new'], { queryParams: { continue: 'viaje' } });
      } else {
        await this.router.navigateByUrl('/');
      }
    } else if (role === 'driver') {
      this.router.navigateByUrl('/');
    } else if (role === 'tenant_admin' || role === 'platform_admin') {
      this.router.navigateByUrl('/');
    }
  }
}
