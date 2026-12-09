export const prerender = false;

import type { APIRoute } from 'astro';
import { getServiceSupabase } from '../../../lib/supabase';
import { esCodigoCuponFormatoValido, normalizarCodigoCupon } from '../../../lib/cupones';

// Rate limiter en memoria para frenar intentos de enumeración por fuerza bruta
const ipValidationHistory = new Map<string, number[]>();
const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS_PER_MINUTE = 12;

function isRateLimited(ip: string): boolean {
  if (!ip) return false;
  const now = Date.now();
  const timestamps = (ipValidationHistory.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_ATTEMPTS_PER_MINUTE) {
    ipValidationHistory.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipValidationHistory.set(ip, timestamps);
  return false;
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const clientIp =
      request.headers.get('CF-Connecting-IP') ||
      request.headers.get('x-forwarded-for') ||
      '';

    if (clientIp && isRateLimited(clientIp)) {
      return new Response(
        JSON.stringify({
          valid: false,
          error: 'RATE_LIMIT_EXCEEDED',
          message: 'Demasiados intentos de validación. Espera un minuto antes de reintentar.',
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const codigo = normalizarCodigoCupon(body?.codigo || '');

    if (!esCodigoCuponFormatoValido(codigo)) {
      return new Response(
        JSON.stringify({
          valid: false,
          error: 'CODIGO_INVALIDO',
          message: 'Ingresa un código válido (mínimo 3 caracteres alfanuméricos).',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const db = getServiceSupabase();
    const rpcPromise = db.rpc('validar_cupon_publico', {
      p_codigo: codigo,
    });

    const timeoutToken = Symbol('timeout');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<typeof timeoutToken>((resolve) => {
      timer = setTimeout(() => resolve(timeoutToken), 2800);
    });

    const raceResult = await Promise.race([rpcPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    if (raceResult === timeoutToken) {
      return new Response(
        JSON.stringify({
          valid: false,
          error: 'TIMEOUT',
          message: 'Intentar de nuevo',
        }),
        { status: 504, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const { data, error } = raceResult;

    if (error) {
      console.error('[Validar Cupón] Error RPC:', error);
      return new Response(
        JSON.stringify({
          valid: false,
          error: 'ERROR_VALIDACION',
          message: 'No se pudo verificar el cupón en la base de datos.',
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!data?.valid) {
      const status = data?.error === 'CUPON_NO_ENCONTRADO' ? 404 : 409;
      return new Response(
        JSON.stringify({
          valid: false,
          error: data?.error || 'CUPON_INVALIDO',
          message: data?.message || 'El cupón ingresado no es válido.',
        }),
        { status, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        valid: true,
        cupon_id: data.cupon_id,
        codigo: data.codigo,
        porcentaje_descuento: Number(data.porcentaje_descuento),
        fecha_expiracion: data.fecha_expiracion,
        usos_restantes: data.usos_restantes ?? null,
        message: data.message,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        valid: false,
        error: 'SERVER_ERROR',
        message: err?.message || 'Error interno al validar el cupón.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
