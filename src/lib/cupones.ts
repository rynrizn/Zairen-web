/**
 * Utilidades puras para validación, generación y cálculo de cupones de descuento.
 * Compartido entre frontend, endpoints SSR y pruebas unitarias.
 */

export const CUPON_PORCENTAJES_PRESET = [5, 10, 15, 20] as const;

export const DEFAULT_CUPON_EXPIRACION_DATE = '2026-12-31';
export const DEFAULT_CUPON_EXPIRACION_ISO = '2026-12-31T23:59:59-04:00';

const CUPON_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface ResultadoDescuentoCupon {
  subtotal: number;
  porcentaje: number;
  totalFinal: number;
  descuento: number;
}

/**
 * Normaliza un código de cupón a mayúsculas sin espacios en los extremos.
 */
export function normalizarCodigoCupon(codigo: string): string {
  return String(codigo ?? '').trim().toUpperCase();
}

/**
 * Valida formato básico de un código de cupón (3-40 caracteres alfanuméricos, guion o guion bajo).
 */
export function esCodigoCuponFormatoValido(codigo: string): boolean {
  const normalizado = normalizarCodigoCupon(codigo);
  return (
    normalizado.length >= 3 &&
    normalizado.length <= 40 &&
    /^[A-Z0-9_-]+$/.test(normalizado)
  );
}

/**
 * Calcula el total con descuento porcentual redondeando SIEMPRE al entero superior
 * cuando existan decimales (ej. 200.20 -> 201), manteniendo precisión ante punto flotante.
 */
export function calcularDescuentoCupon(
  subtotal: number,
  porcentaje: number
): ResultadoDescuentoCupon {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safePct = Math.min(100, Math.max(0, Number(porcentaje) || 0));

  if (safeSubtotal <= 0 || safePct <= 0) {
    return {
      subtotal: safeSubtotal,
      porcentaje: safePct,
      totalFinal: safeSubtotal,
      descuento: 0,
    };
  }

  // Redondeo a 6 decimales antes de Math.ceil para evitar falsos positivos IEEE-754 (ej. 200.00000000000003)
  const precioConDescuento = Number(
    ((safeSubtotal * (100 - safePct)) / 100).toFixed(6)
  );
  const totalFinal = Math.ceil(precioConDescuento);
  const descuento = Math.max(0, Number((safeSubtotal - totalFinal).toFixed(2)));

  return {
    subtotal: safeSubtotal,
    porcentaje: safePct,
    totalFinal,
    descuento,
  };
}

/**
 * Genera un código de cupón aleatorio usando entropía criptográfica sin caracteres ambiguos.
 */
export function generarCodigoCuponAleatorio(
  prefijo: string = 'ZRN',
  longitudSufijo: number = 5
): string {
  const cleanPrefix = normalizarCodigoCupon(prefijo).replace(/[^A-Z0-9_-]/g, '');
  const safeLen = Math.min(12, Math.max(4, Math.floor(longitudSufijo)));
  const bytes = new Uint8Array(safeLen);
  crypto.getRandomValues(bytes);

  let suffix = '';
  for (let i = 0; i < safeLen; i++) {
    suffix += CUPON_ALPHABET[bytes[i] % CUPON_ALPHABET.length];
  }

  return cleanPrefix ? `${cleanPrefix}-${suffix}` : suffix;
}

/**
 * Convierte una fecha YYYY-MM-DD al inicio del día en zona horaria Bolivia (-04:00).
 */
export function fechaInicioDiaBoliviaIso(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return `${clean}T00:00:00-04:00`;
  }
  return new Date().toISOString();
}

/**
 * Convierte una fecha YYYY-MM-DD al final del día en zona horaria Bolivia (-04:00).
 */
export function fechaFinDiaBoliviaIso(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return `${clean}T23:59:59-04:00`;
  }
  return DEFAULT_CUPON_EXPIRACION_ISO;
}
