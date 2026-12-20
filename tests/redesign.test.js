import test from 'node:test';
import assert from 'node:assert/strict';
import { garmentTone } from '../src/lib/garment.ts';
import { landingPoint } from '../src/components/zary/physics.ts';

test('el nombre de la foto prevalece sobre el producto y se ignoran parámetros del CDN', () => {
  assert.equal(garmentTone('/logo-f4-black_r5fdzh.webp?color=white', 'Polera blanca'), 'black');
  assert.equal(garmentTone('/logo-f4-white_zetlin.webp', 'Polera negra'), 'white');
  assert.equal(garmentTone('/photo.webp', 'Logo F4 · Negra'), 'black');
  assert.equal(garmentTone('/logo%20blanco.webp', ''), 'white');
});

test('sin pistas claras se usa el panel neutro', () => {
  assert.equal(garmentTone('/white/013.webp', 'Blackout'), 'unknown');
  assert.equal(garmentTone('/logo.webp', 'Blanco y negro'), 'unknown');
});

const bounds = { x: 300, y: 650 };
test('Zary se posa en el borde más cercano y respeta los límites', () => {
  assert.deepEqual(landingPoint({ x: 40, y: 400 }, [], bounds), { x: 0, y: 400 });
  assert.deepEqual(landingPoint({ x: 299, y: 17 }, [], bounds), { x: 300, y: 0 });
  assert.deepEqual(landingPoint({ x: -30, y: 900 }, [], bounds), { x: 0, y: 650 });
});

test('la inercia sólo toma muestras de los últimos 100 ms', () => {
  const samples = [{ x: 250, y: 135, time: 0 }, { x: 20, y: 200, time: 200 }, { x: 110, y: 200, time: 250 }];
  const start = { x: 110, y: 200 };
  assert.deepEqual(landingPoint(start, samples, bounds), { x: 300, y: 200 });
  samples.push({ ...start, time: 500 });
  assert.deepEqual(landingPoint(start, samples, bounds), { x: 0, y: 200 });
});
