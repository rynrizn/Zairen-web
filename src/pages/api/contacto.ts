export const prerender = false;

import type { APIRoute } from 'astro';
import {
  CONTACT_ACTION, CONTACT_GLOBAL_LIMIT, CONTACT_ORIGIN_LIMIT, CONTACT_RECIPIENT,
  CONTACT_WINDOW_MS, contactResponse, readContactInput,
} from '../../lib/contacto.ts';

interface Statement {
  bind(...values: Array<string | number>): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}

interface ContactEnvironment {
  CONTACT_EMAIL_ENABLED?: string;
  CONTACT_DB?: { prepare(sql: string): Statement };
  CONTACT_TURNSTILE_SECRET_KEY?: string;
  CONTACT_RATE_LIMIT_SECRET?: string;
  CONTACT_RESEND_API_KEY?: string;
  CONTACT_FROM_EMAIL?: string;
}

const delivered = () => contactResponse(200, 'Mensaje enviado. Gracias por escribirnos.');
const unavailable = () => contactResponse(503, 'El envío por correo no está disponible ahora. Puedes escribirnos por WhatsApp.');

async function fingerprint(address: string, secret: string): Promise<string> {
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encode.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, encode.encode(address));
  return Array.from(new Uint8Array(signed), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const POST: APIRoute = async ({ request, url, locals }) => {
  if (request.headers.get('Origin') !== url.origin) return contactResponse(403, 'Abre la página de contacto y vuelve a intentarlo.');
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return contactResponse(415, 'Formato de envío no admitido.');
  }

  const env = locals.runtime?.env as ContactEnvironment | undefined;
  if (env?.CONTACT_EMAIL_ENABLED !== 'true') return unavailable();
  const db = env?.CONTACT_DB;
  const verifySecret = env?.CONTACT_TURNSTILE_SECRET_KEY;
  const rateSecret = env?.CONTACT_RATE_LIMIT_SECRET;
  const emailKey = env?.CONTACT_RESEND_API_KEY;
  const sender = env?.CONTACT_FROM_EMAIL;
  const address = request.headers.get('CF-Connecting-IP');
  if (!db || !verifySecret || !rateSecret || !emailKey || !sender || !address) return unavailable();

  const input = await readContactInput(request);
  if (!input) return contactResponse(400, 'Revisa el correo y escribe un mensaje de 10 a 2000 caracteres.');

  try {
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: verifySecret, response: input.token, remoteip: address }),
      signal: AbortSignal.timeout(8000),
    });
    if (!verification.ok) return unavailable();
    const result = await verification.json() as { success?: boolean; action?: string; hostname?: string };
    if (!result.success || result.action !== CONTACT_ACTION || result.hostname !== url.hostname) {
      return contactResponse(403, 'Completa la verificación y vuelve a intentarlo.');
    }

    const originHash = await fingerprint(address, rateSecret);
    const now = Date.now();
    await db.prepare('DELETE FROM contact_delivery WHERE created_at < ?')
      .bind(now - 26 * CONTACT_WINDOW_MS).run();

    const existing = await db.prepare('SELECT origin_hash, sent FROM contact_delivery WHERE submission = ?')
      .bind(input.submission).first<{ origin_hash: string; sent: number }>();
    if (existing?.origin_hash === originHash && existing.sent) return delivered();

    // Cada llamada al proveedor cuenta, incluidos los reintentos.
    const since = now - CONTACT_WINDOW_MS;
    await db.prepare('DELETE FROM contact_attempt WHERE attempted_at < ?').bind(since).run();
    const quota = await db.prepare(`INSERT INTO contact_attempt (origin_hash, attempted_at)
        SELECT ?, ?
        WHERE (SELECT COUNT(*) FROM contact_attempt WHERE attempted_at >= ?) < ?
          AND (SELECT COUNT(*) FROM contact_attempt WHERE origin_hash = ? AND attempted_at >= ?) < ?`)
      .bind(originHash, now, since, CONTACT_GLOBAL_LIMIT, originHash, since, CONTACT_ORIGIN_LIMIT).run();
    if (!quota.meta.changes) {
      return contactResponse(429, 'Se alcanzó el límite de envíos. Inténtalo más tarde o usa WhatsApp.');
    }

    // La reserva impide que dos peticiones simultáneas envíen el mismo mensaje.
    const reservation = existing
      ? await db.prepare(`UPDATE contact_delivery SET touched_at = ?, attempts = attempts + 1
          WHERE submission = ? AND origin_hash = ? AND sent = 0
          AND attempts < 3 AND touched_at < ? AND created_at > ?`)
        .bind(now, input.submission, originHash, now - 45_000, now - 23 * CONTACT_WINDOW_MS).run()
      : await db.prepare(`INSERT OR IGNORE INTO contact_delivery (submission, origin_hash, created_at, touched_at)
          VALUES (?, ?, ?, ?)`)
        .bind(input.submission, originHash, now, now).run();

    if (!reservation.meta.changes) {
      return contactResponse(409, 'El envío sigue pendiente. Espera un momento antes de reintentar.');
    }

    const delivery = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${emailKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `zairen-contact/${input.submission}`,
      },
      body: JSON.stringify({
        from: sender,
        to: [CONTACT_RECIPIENT],
        reply_to: input.email,
        subject: 'Consulta desde Zairen Lab',
        text: input.message,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!delivery.ok) return unavailable();

    await db.prepare('UPDATE contact_delivery SET sent = 1 WHERE submission = ?')
      .bind(input.submission).run();
    return delivered();
  } catch {
    return unavailable();
  }
};
