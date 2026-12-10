import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addressMaxLength,
  emptyRidePlan,
  pickupInstant,
  readRidePlan,
  ridePlanKey,
  ridePlanLifetimeMs,
  scheduledInstant,
  validateRidePlan,
  writeRidePlan
} from '../src/app/features/plan/ride-plan.ts';

const now = new Date(2027, 0, 18, 10, 0).getTime();
const plan = { pickup: '  Parque Central  ', destination: 'Calle 23 y 12', timing: 'now', scheduledAt: '' };
const scheduled = { ...plan, timing: 'scheduled', scheduledAt: '2027-01-19T10:30' };

function session() {
  const data = new Map();
  return {
    getItem: key => data.get(key),
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}

test('both addresses are required and bounded', () => {
  assert.match(validateRidePlan(emptyRidePlan(), now), /origen y el destino/);
  assert.match(validateRidePlan({ ...plan, destination: 'A'.repeat(addressMaxLength + 1) }, now), /180/);
  assert.equal(validateRidePlan(plan, now), null);
});

test('Ahora uses the instant at review, not the time of planning', () => {
  const confirmedAt = now + 65000;
  assert.equal(pickupInstant(plan, confirmedAt), new Date(confirmedAt).toISOString());
});

test('Programar converts the given local time and rejects impossible or elapsed selections', () => {
  assert.equal(pickupInstant(scheduled, now), new Date(2027, 0, 19, 10, 30).toISOString());
  assert.equal(scheduledInstant('2027-02-30T10:30'), null);
  assert.equal(scheduledInstant('2027-01-19T25:30'), null);
  assert.equal(pickupInstant({ ...scheduled, scheduledAt: '2027-01-18T09:00' }, now), null);
});

test('the per-tab draft round trips without query parameters and expires in one hour', () => {
  const tab = session();
  writeRidePlan(tab, { ...scheduled, email: 'do-not-store@example.invalid' }, now);
  assert.deepEqual(readRidePlan(tab, now), { ...scheduled, pickup: 'Parque Central' });
  assert.doesNotMatch(tab.getItem(ridePlanKey), /email/);
  assert.equal(readRidePlan(session(), now), null);
  assert.equal(readRidePlan(tab, now + ridePlanLifetimeMs), null);
  assert.equal(readRidePlan(tab, now - 1), null);
});

test('corrupt drafts are ignored; a formerly future schedule survives until edit or draft expiry', () => {
  const tab = session();
  tab.setItem(ridePlanKey, '{');
  assert.equal(readRidePlan(tab, now), null);
  const soon = { ...scheduled, scheduledAt: '2027-01-18T10:05' };
  writeRidePlan(tab, soon, now);
  const restored = readRidePlan(tab, now + 10 * 60 * 1000);
  assert.equal(restored.scheduledAt, soon.scheduledAt);
  assert.match(validateRidePlan(restored, now + 10 * 60 * 1000), /futuras/);
  tab.removeItem(ridePlanKey);
  assert.equal(readRidePlan(tab, now), null);
});
