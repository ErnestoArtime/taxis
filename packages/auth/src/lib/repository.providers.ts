import type { Provider } from '@angular/core';
import {
  BookingsRepository,
  DriversRepository,
  NotificationsRepository,
  OperationsRepository,
  PricingRepository,
  TenantsRepository
} from '@taxi/supabase';
import { TaxiAuthService } from './taxi-auth.service';

export function provideTaxiRepositories(): Provider[] {
  return [
    BookingsRepository,
    DriversRepository,
    NotificationsRepository,
    OperationsRepository,
    PricingRepository,
    TenantsRepository
  ].map(repository => ({
    provide: repository,
    useFactory: (auth: TaxiAuthService) => new repository(auth.client),
    deps: [TaxiAuthService]
  }));
}
