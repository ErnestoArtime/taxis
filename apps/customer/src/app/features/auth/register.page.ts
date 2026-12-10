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
    <ion-content class="ion-padding auth-content"
      ><div class="auth-layout">
        <section class="auth-intro">
          <span class="auth-role">Para tus viajes</span>
          <h1>Tu taxi, a tu manera.</h1>
          <p>Crea tu cuenta para reservar y consultar tus viajes.</p>
        </section>
        <section class="auth-form">
          <h2>Crear cuenta</h2>
          <p>Contraseña de al menos 10 caracteres.</p>
          <ion-item>
            <ion-input label="Nombre completo" labelPlacement="stacked" [(ngModel)]="displayName"></ion-input>
          </ion-item>
          <ion-item>
            <ion-input
              label="Correo electrónico"
              labelPlacement="stacked"
              type="email"
              autocomplete="username"
              inputmode="email"
              [(ngModel)]="email"
            ></ion-input>
          </ion-item>
          <ion-item>
            <ion-input label="Teléfono" labelPlacement="stacked" type="tel" [(ngModel)]="phone"></ion-input>
          </ion-item>
          <ion-item>
            <ion-input
              label="Contraseña"
              labelPlacement="stacked"
              type="password"
              autocomplete="new-password"
              [(ngModel)]="password"
            ></ion-input>
          </ion-item>
          <ion-note *ngIf="error" color="danger">{{ error }}</ion-note>
          <ion-note *ngIf="success" color="success">{{ success }}</ion-note>
          <ion-button expand="block" (click)="register()" [disabled]="loading || !email || !password || !displayName">
            {{ loading ? 'Creando cuenta…' : 'Crear cuenta' }}
          </ion-button>
          <p class="login-link">
            ¿Ya tienes cuenta?
            <a routerLink="/login" [queryParams]="continueRide ? { continue: 'viaje' } : {}">Inicia sesión</a>
          </p>
        </section>
      </div></ion-content
    >
  `,
  styles: [
    `
      .login-link {
        text-align: center;
        margin-top: 16px;
      }
    `
  ]
})
export class RegisterPage {
  private auth = inject(TaxiAuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private drafts = inject(RidePlanService);

  get continueRide(): boolean {
    return this.route.snapshot.queryParamMap.get('continue') === 'viaje' && !!this.drafts.read();
  }

  displayName = '';
  email = '';
  phone = '';
  password = '';
  error = '';
  success = '';
  loading = false;

  async register(): Promise<void> {
    if (this.loading) return;
    if (this.password.length < 10) {
      this.error = 'La contraseña debe tener al menos 10 caracteres.';
      return;
    }
    this.loading = true;
    this.error = '';
    this.success = '';

    const result = await this.auth.signUpWithEmail(this.email, this.password, {
      displayName: this.displayName,
      phone: this.phone || undefined
    });

    this.loading = false;

    if (result.error) {
      this.error = result.error;
      return;
    }

    await this.auth.refreshProfile();
    if (this.continueRide) {
      const isCustomer = this.auth.userRole === 'customer';
      this.success = isCustomer ? 'Cuenta creada. Revisa tu trayecto.' : 'Inicia sesión para continuar tu trayecto.';
      await this.router.navigate([isCustomer ? '/booking/new' : '/login'], { queryParams: { continue: 'viaje' } });
      return;
    }
    this.success = 'Cuenta creada. Ya puedes reservar.';
    await this.router.navigateByUrl('/');
  }
}
