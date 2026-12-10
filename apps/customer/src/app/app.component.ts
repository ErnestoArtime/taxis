import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { WorkspaceComponent } from '@taxi/auth';

@Component({
  selector: 'taxi-customer-root',
  standalone: true,
  imports: [IonApp, IonRouterOutlet, WorkspaceComponent],
  template:
    '<ion-app><taxi-workspace app="customer"/><ion-router-outlet id="main-content" tabindex="-1" style="position:relative;flex:1;min-height:0" /></ion-app>'
})
export class AppComponent {}
