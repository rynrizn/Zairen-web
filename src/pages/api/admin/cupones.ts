export const prerender = false;

import type { APIRoute } from 'astro';
import { getServerSupabase, getServiceSupabase } from '../../../lib/supabase';
import {
  esCodigoCuponFormatoValido,
  fechaFinDiaBoliviaIso,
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

  const db = getServiceSupabase();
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

    const { data, error } = await auth.db
      .from('cupon')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return jsonResponse({ success: false, error: error.message }, 500);
    }

    return jsonResponse({ success: true, cupones: data || [] }, 200);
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
    const { id, activo, fechaExpiracion, usosMaximos } = body;

    if (!id || typeof id !== 'string') {
      return jsonResponse({ success: false, error: 'ID de cupón requerido.' }, 400);
    }

    const updates: Record<string, any> = {};
    if (typeof activo === 'boolean') updates.activo = activo;
    if (typeof fechaExpiracion === 'string' && fechaExpiracion.trim()) {
      updates.fecha_expiracion = fechaFinDiaBoliviaIso(fechaExpiracion);
    }
    if (usosMaximos === null) {
      updates.usos_maximos = null;
    } else if (usosMaximos !== undefined) {
      const parsed = Math.floor(Number(usosMaximos));
      if (!Number.isFinite(parsed) || parsed < 1) {
        return jsonResponse({ success: false, error: 'usosMaximos inválido.' }, 400);
      }
      updates.usos_maximos = parsed;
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

    const { count: pedidosCount } = await auth.db
      .from('pedido')
      .select('id', { count: 'exact', head: true })
      .eq('cupon_id', id);

    if ((cuponRow.usos_actuales || 0) > 0 || (pedidosCount || 0) > 0) {
      return jsonResponse(
        {
          success: false,
          error: 'CUPON_EN_USO',
          message: `El cupón "${cuponRow.codigo}" ya tiene usos registrados. Desactívalo en lugar de eliminarlo para preservar el historial.`,
        },
        409
      );
    }

    const { error: delErr } = await auth.db.from('cupon').delete().eq('id', id);
    if (delErr) {
      return jsonResponse({ success: false, error: delErr.message }, 500);
    }

    return jsonResponse(
      { success: true, message: `Cupón "${cuponRow.codigo}" eliminado correctamente.` },
      200
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Error interno al eliminar cupón' },
      500
    );
  }
};
