export const prerender = false;

import type { APIRoute } from 'astro';
import { getServerSupabase, getServiceSupabase } from '../../../lib/supabase';
import {
  esCodigoCuponFormatoValido,
  fechaFinDiaBoliviaIso,
  fechaInicioDiaBoliviaIso,
  generarCodigoCuponAleatorio,
  normalizarCodigoCupon,
} from '../../../lib/cupones';

interface AdminAuthResult {
  ok: true;
  userId: string;
  db: ReturnType<typeof getServiceSupabase>;
}

interface AdminAuthFailure {
  ok: false;
  response: Response;
}

function jsonResponse(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function requireAdmin(request: Request): Promise<AdminAuthResult | AdminAuthFailure> {
  const authHeader = request.headers.get('Authorization');
  const token = authHeader?.replace(/^Bearer\s+/i, '').trim();

  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ success: false, error: 'Autenticación requerida' }, 401),
    };
  }

  const userClient = getServerSupabase(token);
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: jsonResponse({ success: false, error: 'Sesión inválida o expirada' }, 401),
    };
  }

  // Si SUPABASE_SERVICE_ROLE_KEY no está configurada (ej. Cloudflare Pages sin esa var),
  // usar userClient con el JWT del administrador para respetar la política RLS admin_cupon_all
  // sin caer en el cliente anon.
  const hasServiceKey = Boolean(import.meta.env.SUPABASE_SERVICE_ROLE_KEY);
  const db = hasServiceKey ? getServiceSupabase() : userClient;
  const { data: profile, error: profileErr } = await db
    .from('perfil')
    .select('rol, activo')
    .eq('id', user.id)
    .maybeSingle();

  const role = String(profile?.rol || '').toUpperCase();
  if (profileErr || !profile || !profile.activo || !['SUPERADMIN', 'ADMIN'].includes(role)) {
    return {
      ok: false,
      response: jsonResponse(
        { success: false, error: 'No tienes permisos de administrador para gestionar cupones' },
        403
      ),
    };
  }

  return { ok: true, userId: user.id, db };
}

export const GET: APIRoute = async ({ request }) => {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const [cuponesRes, pedidosRes] = await Promise.all([
      auth.db.from('cupon').select('*').order('created_at', { ascending: false }),
      auth.db
        .from('pedido')
        .select('id, numero_orden, cliente_nombre, cupon_id, cupon_codigo, subtotal, descuento, total, estado, created_at')
        .or('cupon_id.not.is.null,cupon_codigo.not.is.null')
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    if (cuponesRes.error) {
      return jsonResponse({ success: false, error: cuponesRes.error.message }, 500);
    }

    return jsonResponse(
      {
        success: true,
        cupones: cuponesRes.data || [],
        usosHistorial: pedidosRes.error ? [] : pedidosRes.data || [],
      },
      200
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Error al cargar cupones' },
      500
    );
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => ({}));
    const modo = body?.modo === 'individual' ? 'individual' : 'lote';
    const porcentaje = Math.round(Number(body?.porcentaje));
    const fechaExpiracion = fechaFinDiaBoliviaIso(String(body?.fechaExpiracion || '2026-12-31'));
    const nota = typeof body?.nota === 'string' && body.nota.trim() ? body.nota.trim() : null;

    if (!Number.isFinite(porcentaje) || porcentaje < 1 || porcentaje > 100) {
      return jsonResponse(
        { success: false, error: 'El porcentaje de descuento debe estar entre 1% y 100%.' },
        400
      );
    }

    let usosMaximos: number | null = 1;
    if (body?.usosMaximos === null || body?.usosMaximos === 'ilimitado') {
      usosMaximos = null;
    } else if (body?.usosMaximos !== undefined) {
      const parsedMax = Math.floor(Number(body.usosMaximos));
      if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 100000) {
        return jsonResponse(
          { success: false, error: 'El límite de usos debe ser un entero mayor o igual a 1.' },
          400
        );
      }
      usosMaximos = parsedMax;
    }

    if (modo === 'individual') {
      const codigo = normalizarCodigoCupon(body?.codigo || '');
      if (!esCodigoCuponFormatoValido(codigo)) {
        return jsonResponse(
          {
            success: false,
            error: 'El código debe tener entre 3 y 40 caracteres (letras, números, - o _).',
          },
          400
        );
      }

      const { data: existing } = await auth.db
        .from('cupon')
        .select('id')
        .eq('codigo', codigo)
        .maybeSingle();

      if (existing) {
        return jsonResponse(
          { success: false, error: `Ya existe un cupón con el código "${codigo}".` },
          409
        );
      }

      const { data: inserted, error: insErr } = await auth.db
        .from('cupon')
        .insert({
          codigo,
          porcentaje_descuento: porcentaje,
          activo: true,
          fecha_expiracion: fechaExpiracion,
          usos_maximos: usosMaximos,
          nota: nota || `Cupón manual ${porcentaje}%`,
          creado_por: auth.userId,
        })
        .select('*')
        .single();

      if (insErr || !inserted) {
        return jsonResponse(
          { success: false, error: insErr?.message || 'No se pudo crear el cupón.' },
          500
        );
      }

      return jsonResponse({ success: true, cupones: [inserted] }, 201);
    }

    // Modo Lote
    const cantidad = Math.floor(Number(body?.cantidad) || 0);
    if (cantidad < 1 || cantidad > 100) {
      return jsonResponse(
        { success: false, error: 'La cantidad a generar por lote debe estar entre 1 y 100.' },
        400
      );
    }

    const prefijo =
      typeof body?.prefijo === 'string' && body.prefijo.trim().length > 0
        ? body.prefijo.trim()
        : `ZRN${porcentaje}`;

    const { data: existingRows } = await auth.db.from('cupon').select('codigo');
    const existingSet = new Set((existingRows || []).map((r: any) => String(r.codigo).toUpperCase()));

    const generatedCodes = new Set<string>();
    let attempts = 0;
    while (generatedCodes.size < cantidad && attempts < cantidad * 15) {
      attempts++;
      const candidate = generarCodigoCuponAleatorio(prefijo, 5);
      if (!existingSet.has(candidate) && !generatedCodes.has(candidate)) {
        generatedCodes.add(candidate);
      }
    }

    if (generatedCodes.size < cantidad) {
      return jsonResponse(
        { success: false, error: 'No se pudieron generar suficientes códigos únicos. Cambia el prefijo.' },
        409
      );
    }

    const rowsToInsert = Array.from(generatedCodes).map((codigo) => ({
      codigo,
      porcentaje_descuento: porcentaje,
      activo: true,
      fecha_expiracion: fechaExpiracion,
      usos_maximos: usosMaximos,
      nota: nota || `Lote admin ${porcentaje}%`,
      creado_por: auth.userId,
    }));

    const { data: insertedBatch, error: batchErr } = await auth.db
      .from('cupon')
      .insert(rowsToInsert)
      .select('*');

    if (batchErr || !insertedBatch) {
      return jsonResponse(
        { success: false, error: batchErr?.message || 'Error al guardar el lote de cupones.' },
        500
      );
    }

    return jsonResponse({ success: true, cupones: insertedBatch }, 201);
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Error interno al crear cupones' },
      500
    );
  }
};

export const PATCH: APIRoute = async ({ request }) => {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => ({}));
    const { id, activo, fechaInicio, fechaExpiracion, usosMaximos, nota } = body;

    if (!id || typeof id !== 'string') {
      return jsonResponse({ success: false, error: 'ID de cupón requerido.' }, 400);
    }

    const { data: currentRow, error: curErr } = await auth.db
      .from('cupon')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (curErr || !currentRow) {
      return jsonResponse({ success: false, error: 'Cupón no encontrado.' }, 404);
    }

    const updates: Record<string, any> = {};
    if (typeof activo === 'boolean') updates.activo = activo;

    const nextInicio =
      typeof fechaInicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaInicio.trim())
        ? fechaInicioDiaBoliviaIso(fechaInicio)
        : currentRow.fecha_inicio;
    const nextExp =
      typeof fechaExpiracion === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaExpiracion.trim())
        ? fechaFinDiaBoliviaIso(fechaExpiracion)
        : currentRow.fecha_expiracion;

    if (new Date(nextExp).getTime() < new Date(nextInicio).getTime()) {
      return jsonResponse(
        { success: false, error: 'La fecha de expiración no puede ser anterior a la fecha de inicio.' },
        400
      );
    }

    if (typeof fechaInicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaInicio.trim())) {
      updates.fecha_inicio = nextInicio;
    }
    if (typeof fechaExpiracion === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaExpiracion.trim())) {
      updates.fecha_expiracion = nextExp;
    }

    if (usosMaximos === null) {
      updates.usos_maximos = null;
    } else if (usosMaximos !== undefined) {
      const parsed = Math.floor(Number(usosMaximos));
      if (!Number.isFinite(parsed) || parsed < 1) {
        return jsonResponse({ success: false, error: 'usosMaximos inválido.' }, 400);
      }
      if (parsed < (currentRow.usos_actuales || 0)) {
        return jsonResponse(
          {
            success: false,
            error: `El límite no puede ser menor a los usos actuales (${currentRow.usos_actuales}).`,
          },
          400
        );
      }
      updates.usos_maximos = parsed;
    }

    if (nota !== undefined) {
      updates.nota = typeof nota === 'string' && nota.trim() ? nota.trim() : null;
    }

    if (Object.keys(updates).length === 0) {
      return jsonResponse({ success: false, error: 'Sin campos válidos para actualizar.' }, 400);
    }

    const { data, error } = await auth.db
      .from('cupon')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      return jsonResponse(
        { success: false, error: error?.message || 'No se pudo actualizar el cupón.' },
        500
      );
    }

    return jsonResponse({ success: true, cupon: data }, 200);
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Error interno al actualizar cupón' },
      500
    );
  }
};

export const DELETE: APIRoute = async ({ request }) => {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => ({}));
    const { id } = body;

    if (!id || typeof id !== 'string') {
      return jsonResponse({ success: false, error: 'ID de cupón requerido.' }, 400);
    }

    const { data: cuponRow } = await auth.db
      .from('cupon')
      .select('id, codigo, usos_actuales')
      .eq('id', id)
      .maybeSingle();

    if (!cuponRow) {
      return jsonResponse({ success: false, error: 'Cupón no encontrado.' }, 404);
    }

    const hadUses = (cuponRow.usos_actuales || 0) > 0;
    const { error: delErr } = await auth.db.from('cupon').delete().eq('id', id);
    if (delErr) {
      return jsonResponse({ success: false, error: delErr.message }, 500);
    }

    return jsonResponse(
      {
        success: true,
        hadUses,
        message: hadUses
          ? `Cupón "${cuponRow.codigo}" eliminado (los pedidos anteriores mantienen su registro histórico).`
          : `Cupón "${cuponRow.codigo}" eliminado correctamente.`,
      },
      200
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Error interno al eliminar cupón' },
      500
    );
  }
};
