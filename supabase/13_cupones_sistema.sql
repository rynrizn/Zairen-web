-- ============================================================
-- ZAIREN LAB // SUPABASE SQL SCHEMA - FASE 0
-- ARCHIVO 13: SISTEMA TEMPORAL DE CUPONES DE DESCUENTO
-- Vigencia por defecto hasta 31/12/2026 + 6 cupones fijos 20%
-- ============================================================

-- 1. Tabla principal de cupones
CREATE TABLE IF NOT EXISTS public.cupon (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR(40) NOT NULL,
    porcentaje_descuento INT NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_inicio TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_expiracion TIMESTAMPTZ NOT NULL DEFAULT '2026-12-31 23:59:59-04'::timestamptz,
    usos_maximos INT DEFAULT 1, -- NULL = usos ilimitados hasta fecha_expiracion
    usos_actuales INT NOT NULL DEFAULT 0,
    nota TEXT,
    creado_por UUID REFERENCES public.perfil(id) ON UPDATE CASCADE ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_cupon_codigo UNIQUE (codigo),
    CONSTRAINT chk_cupon_codigo_normalizado CHECK (
        codigo = UPPER(TRIM(codigo)) AND LENGTH(TRIM(codigo)) >= 3
    ),
    CONSTRAINT chk_cupon_porcentaje CHECK (
        porcentaje_descuento >= 1 AND porcentaje_descuento <= 100
    ),
    CONSTRAINT chk_cupon_usos_maximos CHECK (
        usos_maximos IS NULL OR usos_maximos > 0
    ),
    CONSTRAINT chk_cupon_usos_actuales CHECK (
        usos_actuales >= 0
    ),
    CONSTRAINT chk_cupon_usos_rango CHECK (
        usos_maximos IS NULL OR usos_actuales <= usos_maximos
    ),
    CONSTRAINT chk_cupon_fechas CHECK (
        fecha_expiracion >= fecha_inicio
    )
);

-- Índices para consultas rápidas de vigencia y listado en admin
CREATE INDEX IF NOT EXISTS idx_cupon_activo_exp
    ON public.cupon (activo, fecha_expiracion)
    WHERE activo = TRUE;

CREATE INDEX IF NOT EXISTS idx_cupon_created_at
    ON public.cupon (created_at DESC);

-- 2. Trigger de normalización de código y timestamp
CREATE OR REPLACE FUNCTION public.fn_normalizar_cupon()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.codigo := UPPER(TRIM(NEW.codigo));
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalizar_cupon ON public.cupon;
CREATE TRIGGER trg_normalizar_cupon
BEFORE INSERT OR UPDATE ON public.cupon
FOR EACH ROW
EXECUTE FUNCTION public.fn_normalizar_cupon();

-- 3. Trazabilidad del cupón aplicado en pedidos
ALTER TABLE public.pedido
    ADD COLUMN IF NOT EXISTS cupon_id UUID REFERENCES public.cupon(id) ON UPDATE CASCADE ON DELETE SET NULL;

ALTER TABLE public.pedido
    ADD COLUMN IF NOT EXISTS cupon_codigo VARCHAR(40);

CREATE INDEX IF NOT EXISTS idx_pedido_cupon_id
    ON public.pedido (cupon_id)
    WHERE cupon_id IS NOT NULL;

-- 4. Seguridad Row Level Security (RLS)
-- IMPORTANTE: Los visitantes anónimos NO tienen SELECT directo sobre public.cupon
-- para impedir que enumeren todos los códigos disponibles mediante la API pública.
ALTER TABLE public.cupon ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.cupon FROM anon;
REVOKE ALL ON public.cupon FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cupon TO authenticated;
GRANT ALL ON public.cupon TO service_role;

DROP POLICY IF EXISTS "admin_cupon_all" ON public.cupon;
CREATE POLICY "admin_cupon_all" ON public.cupon
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.perfil p
        WHERE p.id = (SELECT auth.uid())
          AND p.activo = TRUE
          AND UPPER(p.rol) IN ('SUPERADMIN', 'ADMIN')
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.perfil p
        WHERE p.id = (SELECT auth.uid())
          AND p.activo = TRUE
          AND UPPER(p.rol) IN ('SUPERADMIN', 'ADMIN')
    )
);

-- 5. RPC Pública de Validación Exacta (sin listar otros cupones)
CREATE OR REPLACE FUNCTION public.validar_cupon_publico(p_codigo TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_codigo TEXT;
    v_cupon public.cupon%ROWTYPE;
BEGIN
    v_codigo := UPPER(TRIM(COALESCE(p_codigo, '')));

    IF LENGTH(v_codigo) < 3 THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CODIGO_INVALIDO',
            'message', 'Ingresa un código de cupón válido.'
        );
    END IF;

    SELECT *
    INTO v_cupon
    FROM public.cupon
    WHERE codigo = v_codigo
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CUPON_NO_ENCONTRADO',
            'message', 'El código ingresado no existe.'
        );
    END IF;

    IF NOT v_cupon.activo THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CUPON_INACTIVO',
            'message', 'Este cupón no se encuentra activo.'
        );
    END IF;

    IF CURRENT_TIMESTAMP < v_cupon.fecha_inicio THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CUPON_NO_VIGENTE',
            'message', 'Este cupón aún no entra en vigencia.'
        );
    END IF;

    IF CURRENT_TIMESTAMP > v_cupon.fecha_expiracion THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CUPON_EXPIRADO',
            'message', 'Este cupón ha expirado.'
        );
    END IF;

    IF v_cupon.usos_maximos IS NOT NULL AND v_cupon.usos_actuales >= v_cupon.usos_maximos THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'error', 'CUPON_AGOTADO',
            'message', 'Este cupón ya fue utilizado y alcanzó su límite de usos.'
        );
    END IF;

    RETURN jsonb_build_object(
        'valid', TRUE,
        'cupon_id', v_cupon.id,
        'codigo', v_cupon.codigo,
        'porcentaje_descuento', v_cupon.porcentaje_descuento,
        'fecha_expiracion', v_cupon.fecha_expiracion,
        'usos_restantes', CASE
            WHEN v_cupon.usos_maximos IS NULL THEN NULL
            ELSE v_cupon.usos_maximos - v_cupon.usos_actuales
        END,
        'message', FORMAT('Cupón %s aplicado (%s%% de descuento).', v_cupon.codigo, v_cupon.porcentaje_descuento)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.validar_cupon_publico(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validar_cupon_publico(TEXT) TO anon, authenticated, service_role;

-- 6. RPC Atómica de Consumo de Cupón (exclusiva para servidor / service_role)
CREATE OR REPLACE FUNCTION public.consumir_cupon_pedido(p_codigo TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_codigo TEXT;
    v_cupon public.cupon%ROWTYPE;
BEGIN
    v_codigo := UPPER(TRIM(COALESCE(p_codigo, '')));

    IF LENGTH(v_codigo) < 3 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CODIGO_INVALIDO',
            'message', 'Código de cupón inválido.'
        );
    END IF;

    -- Bloqueo de fila para evitar condiciones de carrera entre dos pedidos simultáneos
    SELECT *
    INTO v_cupon
    FROM public.cupon
    WHERE codigo = v_codigo
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CUPON_NO_ENCONTRADO',
            'message', 'El cupón ya no existe.'
        );
    END IF;

    IF NOT v_cupon.activo THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CUPON_INACTIVO',
            'message', 'El cupón fue desactivado.'
        );
    END IF;

    IF CURRENT_TIMESTAMP < v_cupon.fecha_inicio THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CUPON_NO_VIGENTE',
            'message', 'El cupón aún no está vigente.'
        );
    END IF;

    IF CURRENT_TIMESTAMP > v_cupon.fecha_expiracion THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CUPON_EXPIRADO',
            'message', 'El cupón ha expirado.'
        );
    END IF;

    IF v_cupon.usos_maximos IS NOT NULL AND v_cupon.usos_actuales >= v_cupon.usos_maximos THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error', 'CUPON_AGOTADO',
            'message', 'El cupón ya fue utilizado anteriormente.'
        );
    END IF;

    UPDATE public.cupon
    SET usos_actuales = usos_actuales + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = v_cupon.id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'cupon_id', v_cupon.id,
        'codigo', v_cupon.codigo,
        'porcentaje_descuento', v_cupon.porcentaje_descuento,
        'fecha_expiracion', v_cupon.fecha_expiracion
    );
END;
$$;

REVOKE ALL ON FUNCTION public.consumir_cupon_pedido(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_cupon_pedido(TEXT) TO service_role;

-- 7. Seed inicial: 6 cupones fijos del 20% (1 uso cada uno, válidos hasta 31/12/2026)
INSERT INTO public.cupon (codigo, porcentaje_descuento, activo, fecha_expiracion, usos_maximos, nota)
VALUES
    ('ZRN20-K7M4', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #1'),
    ('ZRN20-P9X2', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #2'),
    ('ZRN20-V3N8', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #3'),
    ('ZRN20-H5R6', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #4'),
    ('ZRN20-T8W4', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #5'),
    ('ZRN20-C2Q9', 20, TRUE, '2026-12-31 23:59:59-04'::timestamptz, 1, 'Cupón fijo inicial 20% #6')
ON CONFLICT (codigo) DO NOTHING;
