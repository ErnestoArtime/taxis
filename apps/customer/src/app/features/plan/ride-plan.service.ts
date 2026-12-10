import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TAXI_AUTH_CONFIG, TaxiAuthService } from '@taxi/auth';
import { readRidePlan, ridePlanKey, ridePlanLifetimeMs, writeRidePlan, type RidePlan } from './ride-plan';

@Injectable({ providedIn: 'root' })
export class RidePlanService {
  private readonly agency = inject(TAXI_AUTH_CONFIG).tenantSlug;
  private readonly auth = inject(TaxiAuthService);
  private current: { plan: RidePlan; savedAt: number; owner?: { userId: string; tenantId: string } } | null = null;

  constructor() {
    try {
      const agencyKey = ridePlanKey + '.active-agency';
      const previous = sessionStorage.getItem(agencyKey);
      if (previous && previous !== this.agency) sessionStorage.removeItem(ridePlanKey + '.' + previous);
      sessionStorage.setItem(agencyKey, this.agency);
    } catch {
      // Drafts still work in memory.
    }
    this.auth.currentUser$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(user => {
      if (this.current?.owner && user?.id !== this.current.owner.userId) this.current = null;
    });
  }

  private scopedKey(key: string): string {
    return key + '.' + this.agency;
  }

  save(plan: RidePlan): void {
    this.clear();
    const { userId, tenantId } = this.auth;
    if (userId && !tenantId) return;
    const owner = userId && tenantId ? { userId, tenantId } : undefined;
    this.current = { plan: { ...plan }, savedAt: Date.now(), owner };
    if (owner) return;
    try {
      writeRidePlan({ setItem: (key, value) => sessionStorage.setItem(this.scopedKey(key), value) }, plan);
    } catch {
      // Keep the draft in memory when this browser does not allow session storage.
    }
  }

  read(): RidePlan | null {
    const owner = this.current?.owner;
    if (owner && (this.auth.userId !== owner.userId || this.auth.tenantId !== owner.tenantId)) {
      this.current = null;
    }
    try {
      const saved = readRidePlan({ getItem: key => sessionStorage.getItem(this.scopedKey(key)) });
      if (saved) return saved;
      sessionStorage.removeItem(this.scopedKey(ridePlanKey));
    } catch {
      // Storage is optional.
    }
    return this.current && Date.now() - this.current.savedAt < ridePlanLifetimeMs
      ? { ...this.current.plan }
      : null;
  }

  get ownedByActiveCustomer(): boolean {
    const owner = this.current?.owner;
    return !!owner && owner.userId === this.auth.userId && owner.tenantId === this.auth.tenantId;
  }

  take(): RidePlan | null {
    const plan = this.read();
    this.clear();
    return plan;
  }

  clear(): void {
    this.current = null;
    try {
      sessionStorage.removeItem(this.scopedKey(ridePlanKey));
    } catch {
      // Storage is optional.
    }
  }
}
