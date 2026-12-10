import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPoint, placesFrom, previewFrom, RutaHabanaClient } from '../src/app/features/plan/ruta-habana.ts';

const signal = AbortSignal.timeout(3000);
const a = { lat: 23.136, lng: -82.39 };
const b = { lat: 23.132, lng: -82.38 };

test('precisión y cambio de lon a lng sin confundir ubicación con texto de completamiento', () => {
  const result = placesFrom(
    {
      places: [
        { lat: a.lat, lon: a.lng, label: '23 y 12', precision: 'esquina' },
        { lat: b.lat, lon: b.lng, label: 'Centro Habana', precision: 'municipio' },
        { label: 'Calle 13 % Calzada y Línea', completion: true },
        { lat: a.lng, lon: a.lat, label: 'Mal formado' }
      ]
    },
    false
  );
  assert.equal(result.places.length, 3);
  assert.equal(result.places[0].lng, a.lng);
  assert.equal(result.places[0].approximate, false);
  assert.equal(result.places[1].approximate, true);
  assert.ok(result.places[2].completion);
  assert.equal(mapPoint(NaN, -82), undefined);
});

test('solo rutas de carro con geometría, no distancia de aire ni una respuesta inválida', () => {
  const line = [
    [a.lng, a.lat],
    [b.lng, b.lat]
  ];
  assert.deepEqual(previewFrom({ mode: 'auto', routes: [{ km: 2, seconds: 80, line }] }), {
    km: 2,
    seconds: 80,
    line: [
      [a.lat, a.lng],
      [b.lat, b.lng]
    ]
  });
  assert.equal(previewFrom({ mode: 'auto', airKm: 1.2, routes: [] }), null);
  assert.equal(previewFrom({ mode: 'bicycle', routes: [{ km: 2, seconds: 80, line }] }), null);
  assert.equal(previewFrom({ mode: 'auto', routes: [{ km: 2, seconds: 80, line: [[0, 0], line[1]] }] }), null);
});

test('usa cuatro rutas de solo lectura, sin cookies y con rol de origen y destino', async () => {
  const requests = [];
  const service = new RutaHabanaClient(async (url, options) => {
    requests.push([new URL(url, 'https://taxi.example'), options]);
    return Response.json(url.includes('/reverse') ? { place: { label: 'Reina', area: 'Centro Habana' } } : {});
  });
  await service.search('23 y 12', 'pickup', false, signal);
  await service.search('Infanta & Reina', 'destination', true, signal);
  assert.equal(await service.reverse(a, signal), 'Reina · Centro Habana');
  assert.equal(await service.carRoute(a, b, signal), null);
  assert.deepEqual(
    requests.map(([u]) => u.pathname),
    ['/ruta-habana-api/suggest', '/ruta-habana-api/place', '/ruta-habana-api/reverse', '/ruta-habana-api/route']
  );
  assert.equal(requests[0][0].searchParams.get('role'), 'origin');
  assert.equal(requests[1][0].searchParams.get('q'), 'Infanta & Reina');
  assert.equal(requests[1][0].searchParams.get('role'), 'destination');
  assert.equal(requests[3][0].searchParams.get('mode'), 'auto');
  assert.ok(
    requests.every(([, opts]) => opts.credentials === 'omit' && opts.cache === 'no-store' && opts.signal === signal)
  );
});

test('sin camino encontrado no hay línea ficticia y 503 no equivale a una respuesta válida', async () => {
  const impossible = new RutaHabanaClient(async () => Response.json({}, { status: 422 }));
  const unavailable = new RutaHabanaClient(async () => Response.json({}, { status: 503 }));
  assert.equal(await impossible.carRoute(a, b, signal), null);
  await assert.rejects(unavailable.carRoute(a, b, signal));
});

test('el indicador por agencia falla cerrado sin configuración válida', async () => {
  const from = response => new RutaHabanaClient(async () => response).pilotAgency(signal);
  assert.equal(await from(Response.json({ agency: 'habana' })), 'habana');
  assert.equal(await from(Response.json({ agency: null })), null);
  assert.equal(await from(Response.json({ agency: '../otra' })), null);
  assert.equal(await from(new Response('<!doctype html>')), null);
});
