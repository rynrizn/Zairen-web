import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { POST } from '../src/pages/api/contacto.ts';
import { verifyStoreTurnstile } from '../src/lib/turnstile.ts';

const origin = 'https://zairen.test';
const url = new URL('/api/contacto', origin);

function environment(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync(new URL('../cloudflare/contacto-schema.sql', import.meta.url), 'utf8'));
  return {
    CONTACT_EMAIL_ENABLED: 'true',
    CONTACT_TURNSTILE_SECRET_KEY: 'testing',
    CONTACT_RATE_LIMIT_SECRET: 'testing',
    CONTACT_RESEND_API_KEY: 'testing',
    CONTACT_FROM_EMAIL: 'contact@example.test',
    CONTACT_DB: {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        return {
          bind(...params) {
            return {
              first: async () => statement.get(...params) ?? null,
              run: async () => ({ meta: { changes: Number(statement.run(...params).changes) } }),
            };
          },
        };
      },
    },
  };
}

function send(env, { from = origin, ip = '192.0.2.1', submission = crypto.randomUUID() } = {}) {
  const request = new Request(url, {
    method: 'POST',
    headers: { Origin: from, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify({
      email: 'cliente@example.test', message: 'Consulta sobre una polera', token: 'test-response', submission,
    }),
  });
  return POST({ request, url, locals: { runtime: { env } } });
}

function mockServices(t, success = true) {
  const emails = [];
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    if (new URL(target).hostname === 'challenges.cloudflare.com') {
      return Response.json({ success, action: 'zairen_contact', hostname: 'zairen.test' });
    }
    if (new URL(target).hostname === 'api.resend.com') {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: 'test-email' });
    }
    throw new Error('Solicitud no prevista');
  });
  return emails;
}

test('contacto solo acepta su origen y falla cerrado sin configuración o Turnstile', async (t) => {
  const emails = mockServices(t, false);
  assert.equal((await send({}, { from: 'https://otro.test' })).status, 403);
  assert.equal((await send({})).status, 503);
  assert.equal((await send({ ...environment(t), CONTACT_EMAIL_ENABLED: 'false' })).status, 503);
  assert.equal((await send(environment(t))).status, 403);
  assert.equal(emails.length, 0);
});

test('contacto conserva destinatario, Reply-To e idempotencia', async (t) => {
  const emails = mockServices(t);
  const env = environment(t);
  const submission = crypto.randomUUID();
  assert.equal((await send(env, { submission })).status, 200);
  assert.equal((await send(env, { submission })).status, 200);
  assert.equal(emails.length, 1);
  assert.deepEqual(emails[0].to, ['zairenlab@gmail.com']);
  assert.equal(emails[0].reply_to, 'cliente@example.test');
});

test('contacto aplica límites de cuatro por origen y treinta y cinco globales', async (t) => {
  const emails = mockServices(t);
  const env = environment(t);
  for (let index = 0; index < 4; index++) assert.equal((await send(env)).status, 200);
  assert.equal((await send(env)).status, 429);
  for (let index = 2; index <= 32; index++) {
    assert.equal((await send(env, { ip: `192.0.2.${index}` })).status, 200);
  }
  assert.equal((await send(env, { ip: '192.0.2.33' })).status, 429);
  assert.equal(emails.length, 35);
});

test('el checkout no autoriza si falla el servicio de verificación', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('servicio fuera de línea'); });
  assert.equal(await verifyStoreTurnstile('secret-testing', 'respuesta', 'zairen.test'), false);
});
