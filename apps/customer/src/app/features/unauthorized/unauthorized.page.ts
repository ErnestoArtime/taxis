import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent } from '@ionic/angular/standalone';

@Component({
  standalone: true,
  imports: [IonButton, IonContent, RouterLink],
  template: `
    <ion-content class="ion-padding"
      ><section class="empty-state">
        <h1>No tienes acceso</h1>
        <p>Inicia sesión para continuar.</p>
        <ion-button routerLink="/login">Iniciar sesión</ion-button>
      </section></ion-content
    >
  `
})
export class UnauthorizedPage {}
