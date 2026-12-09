import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularDescuentoCupon,
  esCodigoCuponFormatoValido,
  fechaFinDiaBoliviaIso,
  fechaInicioDiaBoliviaIso,
  generarCodigoCuponAleatorio,
  normalizarCodigoCupon,
} from '../src/lib/cupones.ts';

test('calcularDescuentoCupon redondea decimales siempre al entero superior (200.2 -> 201)', () => {
  const res = calcularDescuentoCupon(250.25, 20);
  assert.equal(res.totalFinal, 201);
  assert.equal(res.descuento, 49.25);
});

test('calcularDescuentoCupon mantiene enteros exactos sin subirlos por error flotante', () => {
  const res20 = calcularDescuentoCupon(250, 20);
  assert.equal(res20.totalFinal, 200);
  assert.equal(res20.descuento, 50);

  const res15 = calcularDescuentoCupon(100, 15);
  assert.equal(res15.totalFinal, 85);
  assert.equal(res15.descuento, 15);
});

test('calcularDescuentoCupon funciona con 5%, 10%, 15% y 20% redondeando al techo', () => {
  assert.equal(calcularDescuentoCupon(145, 5).totalFinal, 138); // 137.75 -> 138
  assert.equal(calcularDescuentoCupon(145, 10).totalFinal, 131); // 130.5 -> 131
  assert.equal(calcularDescuentoCupon(145, 15).totalFinal, 124); // 123.25 -> 124
  assert.equal(calcularDescuentoCupon(199, 20).totalFinal, 160); // 159.2 -> 160
});

test('calcularDescuentoCupon maneja valores límite de forma segura', () => {
  assert.deepEqual(calcularDescuentoCupon(0, 20), {
    subtotal: 0,
    porcentaje: 20,
    totalFinal: 0,
    descuento: 0,
  });
  assert.equal(calcularDescuentoCupon(150, 0).totalFinal, 150);
  assert.equal(calcularDescuentoCupon(150, 100).totalFinal, 0);
  assert.equal(calcularDescuentoCupon(-50, 20).totalFinal, 0);
});

test('normalizarCodigoCupon y esCodigoCuponFormatoValido limpian y validan correctamente', () => {
  assert.equal(normalizarCodigoCupon('  zrn20-k7m4  '), 'ZRN20-K7M4');
  assert.equal(esCodigoCuponFormatoValido('zrn20-k7m4'), true);
  assert.equal(esCodigoCuponFormatoValido('ab'), false);
  assert.equal(esCodigoCuponFormatoValido('ZRN 20'), false);
  assert.equal(esCodigoCuponFormatoValido('ZRN$20'), false);
});

test('generarCodigoCuponAleatorio mantiene el prefijo común con sufijos distintos', () => {
  const code1 = generarCodigoCuponAleatorio('zrn10', 5);
  const code2 = generarCodigoCuponAleatorio('zrn10', 5);
  assert.match(code1, /^ZRN10-[A-HJ-NP-Z2-9]{5}$/);
  assert.match(code2, /^ZRN10-[A-HJ-NP-Z2-9]{5}$/);
  assert.notEqual(code1, code2);
  assert.equal(esCodigoCuponFormatoValido(code1), true);
});

test('fechaInicioDiaBoliviaIso y fechaFinDiaBoliviaIso normalizan fechas YYYY-MM-DD a -04:00', () => {
  assert.equal(fechaInicioDiaBoliviaIso('2026-12-09'), '2026-12-09T00:00:00-04:00');
  assert.equal(fechaFinDiaBoliviaIso('2026-12-31'), '2026-12-31T23:59:59-04:00');
});
