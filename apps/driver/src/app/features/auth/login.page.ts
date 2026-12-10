import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NgIf } from '@angular/common';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonNote,
  IonTitle,
  IonToolbar
} from '@ionic/angular/standalone';
import { TaxiAuthService } from '@taxi/auth';

@Component({
  standalone: true,
  imports: [
    NgIf,
    FormsModule,
    RouterLink,
    IonButton,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonNote,
    IonTitle,
    IonToolbar
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Acceso de choferes</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <main class="operator-access">
        <span class="desk-label">Turno de conducción</span>
        <h1>Iniciar sesión</h1>
        <p>Consulta tus servicios asignados y actualiza el estado de cada recorrido.</p>
        <ion-item>
          <ion-input
            label="Correo electrónico"
            labelPlacement="stacked"
            type="email"
            autocomplete="username"
            [(ngModel)]="email"
          ></ion-input>
        </ion-item>
        <ion-item>
          <ion-input
            label="Contraseña"
            labelPlacement="stacked"
            type="password"
            autocomplete="current-password"
            [(ngModel)]="password"
          ></ion-input>
        </ion-item>
        <ion-note *ngIf="error">{{ error }}</ion-note>
        <ion-button expand="block" (click)="login()" [disabled]="loading">
          {{ loading ? 'Entrando...' : 'Entrar' }}
        </ion-button>
        <p class="register-link">¿No tienes cuenta? <a routerLink="/register">Registrate</a></p>
      </main></ion-content
    >
  `,
  styles: [
    `
      .register-link {
        text-align: center;
        margin-top: 16px;
      }
    `
  ]
})
export class LoginPage {
  private auth = inject(TaxiAuthService);
  private router = inject(Router);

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

    this.router.navigateByUrl('/');
  }
}
