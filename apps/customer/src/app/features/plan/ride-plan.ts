export const ridePlanKey = 'taxi.customer.ride-plan.v1';
export const ridePlanLifetimeMs = 60 * 60 * 1000;
export const addressMaxLength = 180;

export interface RidePlan {
  pickup: string;
  destination: string;
  timing: 'now' | 'scheduled';
  scheduledAt: string;
}

export const emptyRidePlan = (): RidePlan => ({ pickup: '', destination: '', timing: 'now', scheduledAt: '' });

export function scheduledInstant(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  if (year < 100) return null;
  const instant = new Date(year, month - 1, day, hour, minute);
  return instant.getFullYear() === year &&
    instant.getMonth() === month - 1 &&
    instant.getDate() === day &&
    instant.getHours() === hour &&
    instant.getMinutes() === minute
    ? instant
    : null;
}

export function validateRidePlan(plan: RidePlan, now = Date.now()): string | null {
  if (!plan.pickup.trim() || !plan.destination.trim()) return 'Escribe el origen y el destino.';
  if (plan.pickup.trim().length > addressMaxLength || plan.destination.trim().length > addressMaxLength) {
    return 'Acorta las direcciones a 180 caracteres como máximo.';
  }
  if (plan.timing === 'scheduled') {
    const time = scheduledInstant(plan.scheduledAt);
    if (!time || time.getTime() <= now) return 'Elige una fecha y una hora futuras.';
  }
  return null;
}

export function pickupInstant(plan: RidePlan, now = Date.now()): string | null {
  if (validateRidePlan(plan, now)) return null;
  return (plan.timing === 'scheduled' ? scheduledInstant(plan.scheduledAt) : new Date(now))?.toISOString() ?? null;
}

export function writeRidePlan(store: Pick<Storage, 'setItem'>, plan: RidePlan, now = Date.now()): void {
  store.setItem(
    ridePlanKey,
    JSON.stringify({
      savedAt: now,
      plan: {
        pickup: plan.pickup.trim(),
        destination: plan.destination.trim(),
        timing: plan.timing,
        scheduledAt: plan.timing === 'scheduled' ? plan.scheduledAt : ''
      }
    })
  );
}

export function readRidePlan(store: Pick<Storage, 'getItem'>, now = Date.now()): RidePlan | null {
  try {
    const value: unknown = JSON.parse(store.getItem(ridePlanKey) ?? 'null');
    if (!value || typeof value !== 'object' || !('savedAt' in value) || !('plan' in value)) return null;
    if (typeof value.savedAt !== 'number' || value.savedAt > now || now - value.savedAt >= ridePlanLifetimeMs)
      return null;
    const plan = value.plan;
    if (
      !plan ||
      typeof plan !== 'object' ||
      !('pickup' in plan) ||
      !('destination' in plan) ||
      !('timing' in plan) ||
      !('scheduledAt' in plan) ||
      typeof plan.pickup !== 'string' ||
      typeof plan.destination !== 'string' ||
      (plan.timing !== 'now' && plan.timing !== 'scheduled') ||
      typeof plan.scheduledAt !== 'string'
    )
      return null;
    if (
      !plan.pickup.trim() ||
      !plan.destination.trim() ||
      plan.pickup.length > addressMaxLength ||
      plan.destination.length > addressMaxLength ||
      (plan.timing === 'scheduled' && !scheduledInstant(plan.scheduledAt))
    )
      return null;
    return { pickup: plan.pickup, destination: plan.destination, timing: plan.timing, scheduledAt: plan.scheduledAt };
  } catch {
    return null;
  }
}
