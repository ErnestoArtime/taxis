import { bootstrapApplication } from '@angular/platform-browser';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { provideRouter } from '@angular/router';
import { APP_INITIALIZER } from '@angular/core';
import { TaxiAuthService, TAXI_AUTH_CONFIG, provideTaxiRepositories } from '@taxi/auth';
import { AppComponent } from './app/app.component';
import { appRoutes } from './app/app.routes';
import { environment } from './environments/environment';

function initAuth(auth: TaxiAuthService): () => Promise<void> {
  return () => auth.init();
}

bootstrapApplication(AppComponent, {
  providers: [
    provideIonicAngular({ animated: false }),
    ...provideTaxiRepositories(),
    provideRouter(appRoutes),
    { provide: TAXI_AUTH_CONFIG, useValue: environment },
    {
      provide: APP_INITIALIZER,
      useFactory: initAuth,
      deps: [TaxiAuthService],
      multi: true
    }
  ]
}).catch(error => console.error(error));

if ('serviceWorker' in navigator && environment.production) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/service-worker.js')
      .catch(error => console.error('No se pudo activar el modo instalable', error));
  });
}
