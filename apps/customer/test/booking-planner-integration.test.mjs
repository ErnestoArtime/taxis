import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

// Exercise the actual view methods, with only fake services and no Angular DOM.
const source = await readFile(new URL('../src/app/features/booking/new-booking.page.ts', import.meta.url), 'utf8');
function section(start, end) {
  const i = source.indexOf(start);
  const j = end ? source.indexOf(end, i + 1) : source.lastIndexOf('}');
  assert(i >= 0 && j > i, start);
  return source.slice(i, j);
}
const js = stripTypeScriptTypes(
  'class Booking {\n' +
    section('  private async restoreDraft', '  private async loadVehicleClasses') +
    section('  async estimatePrice()', '  async createBooking()') +
    section('  async createBooking()') +
    '}'
);
const Booking = new Function(js + '\nreturn Booking;')();
const future = '2099-10-22T12:30';
const draft = { pickup: 'Origen simulado', destination: 'Destino simulado', timing: 'scheduled', scheduledAt: future };
function fixture() {
  let stored = { ...draft };
  const view = Object.assign(new Booking(), {
    auth: { userId: 'user-a', tenantId: 'agency-a', userRole: 'customer' },
    tenantConfig: { tenantSlug: 'slug-a' },
    tenantsRepo: { getBrandingBySlug: async () => ({ data: { tenant_id: 'agency-a' } }) },
    drafts: {
      read: () => stored,
      take: () => { const p = stored; stored = null; return p; }
    },
    pickupAddress: '', dropoffAddress: '', pickupAt: '', pickupPlace: null, dropoffPlace: null,
    passengerCount: 1, vehicleClasses: [], vehicleClassId: '',
    distanceKm: null, durationMin: null, viewActive: true, estimateSequence: 0, loading: false,
    bookingsRepo: { createRequest: async () => assert.fail('No automatic reservation allowed') },
    toastCtrl: { create: async () => ({ present: () => {} }) },
  });
  return view;
}
const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};

test('matching agency can resume all guest fields; restoration never sends a booking', async () => {
  const view = fixture();
  await view.restoreDraft();
  assert.equal(view.pickupAddress, draft.pickup);
  assert.equal(view.dropoffAddress, draft.destination);
  assert.equal(view.pickupAt, draft.scheduledAt);
  assert.equal(view.drafts.read(), null);
});

test('returning to a cached review installs the new plan and clears stale map and estimate values', async () => {
  const view = fixture();
  view.pickupAddress = 'Anterior';
  view.dropoffAddress = 'Punto anterior';
  view.pickupPlace = { coordinates: { lat: 23.1, lng: -82.4 } };
  view.dropoffPlace = { coordinates: { lat: 23.2, lng: -82.3 } };
  view.distanceKm = 5;
  view.durationMin = 10;
  view.estimate = { currency: 'CUP', subtotal: 100 };
  await view.restoreDraft();
  assert.equal(view.pickupAddress, draft.pickup);
  assert.equal(view.dropoffAddress, draft.destination);
  assert.equal(view.pickupPlace, null);
  assert.equal(view.dropoffPlace, null);
  assert.equal(view.distanceKm, null);
  assert.equal(view.durationMin, null);
  assert.equal(view.estimate, null);
});

test('a different account tenant cannot consume or show the guest draft', async () => {
  const view = fixture();
  view.auth.tenantId = 'agency-b';
  await view.restoreDraft();
  assert.equal(view.pickupAddress, '');
  assert.equal(view.dropoffAddress, '');
  assert.match(view.planNotice, /agencia/);
  assert.deepEqual(view.drafts.read(), draft);
});

test('a pending agency lookup does not overwrite a manually edited form', async () => {
  const view = fixture();
  const delayed = deferred();
  view.tenantsRepo.getBrandingBySlug = () => delayed.promise;
  const restore = view.restoreDraft();
  view.pickupAddress = 'Cambiado en revisión';
  delayed.resolve({ data: { tenant_id: 'agency-a' } });
  await restore;
  assert.equal(view.pickupAddress, 'Cambiado en revisión');
  assert.deepEqual(view.drafts.read(), draft);
});

test('the first of two identical quote requests cannot overwrite the newer result', async () => {
  const view = fixture();
  view.pickupAddress = draft.pickup;
  const results = [deferred(), deferred()];
  let index = 0;
  view.pricingRepo = { estimate: () => results[index++].promise };
  const first = view.estimatePrice();
  const second = view.estimatePrice();
  results[1].resolve({ data: { currency: 'CUP', subtotal: 120 } });
  await second;
  results[0].resolve({ data: { currency: 'CUP', subtotal: 10 } });
  await first;
  assert.equal(view.estimate.subtotal, 120);
});

test('an account or input change invalidates an in-flight price', async () => {
  const view = fixture();
  view.pickupAddress = draft.pickup;
  const old = deferred();
  view.pricingRepo = { estimate: () => old.promise };
  const pending = view.estimatePrice();
  view.auth.tenantId = 'agency-b';
  view.pickupAddress = 'Punto distinto';
  old.resolve({ data: { currency: 'CUP', subtotal: 66 } });
  await pending;
  assert.equal(view.estimate, null);
});

test('editing during route calculation never sends the old reviewed payload', async () => {
  const view = fixture();
  view.pickupAddress = draft.pickup;
  view.dropoffAddress = draft.destination;
  view.pickupPlace = { coordinates: { lat: 23.1, lng: -82.4 } };
  view.dropoffPlace = { coordinates: { lat: 23.2, lng: -82.3 } };
  const route = deferred();
  view.mapsProvider = { getDistanceKm: () => route.promise, getDurationMinutes: async () => 25 };
  const ready = view.createBooking();
  view.pickupAddress = 'Nuevo origen';
  route.resolve(7);
  await ready;
  assert.equal(view.loading, false);
  assert.match(view.error, /trayecto o la cuenta cambió/);
});
