import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from '@/lib/toast';
import { supabase } from '../../../lib/supabase';
import type { Cupon } from '../../../types/database';
import {
  CUPON_PORCENTAJES_PRESET,
  DEFAULT_CUPON_EXPIRACION_DATE,
  generarCodigoCuponAleatorio,
} from '../../../lib/cupones';
import { ModalPortal } from '../../ui/ModalPortal';
import { useBodyScrollLock } from '../../../hooks/useBodyScrollLock';
import {
  Ticket,
  Plus,
  Copy,
  Check,
  Trash2,
  Power,
  Search,
  Sparkles,
  RefreshCw,
  Pencil,
  Calendar,
  History,
  Dices,
  X,
  AlertCircle,
} from 'lucide-react';

type EstadoCupon = 'DISPONIBLE' | 'AGOTADO' | 'EXPIRADO' | 'INACTIVO';
type FiltroEstado = 'TODOS' | 'DISPONIBLE' | 'USADOS' | 'AGOTADO' | 'EXPIRADO' | 'INACTIVO';
type ModoCreacion = 'lote' | 'individual';
type TipoUso = 'unico' | 'multiple' | 'ilimitado';
type VistaAdmin = 'cupones' | 'historial';

interface UsoHistorialItem {
  id: string;
  numero_orden: number | null;
  cliente_nombre: string | null;
  cupon_id: string | null;
  cupon_codigo: string | null;
  subtotal: number;
  descuento: number;
  total: number;
  estado: string;
  created_at: string;
}

function getEstadoCupon(cupon: Cupon): EstadoCupon {
  if (!cupon.activo) return 'INACTIVO';
  if (new Date(cupon.fecha_expiracion).getTime() < Date.now()) return 'EXPIRADO';
  if (cupon.usos_maximos !== null && cupon.usos_actuales >= cupon.usos_maximos) {
    return 'AGOTADO';
  }
  return 'DISPONIBLE';
}

function formatFechaCorta(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatFechaHora(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

function isoToBoliviaDateInput(iso?: string | null, fallback = DEFAULT_CUPON_EXPIRACION_DATE): string {
  if (!iso) return fallback;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return fallback;
    // Ajustar a UTC-4 (Bolivia) para extraer YYYY-MM-DD exacto
    const boliviaMs = d.getTime() - 4 * 60 * 60 * 1000;
    return new Date(boliviaMs).toISOString().slice(0, 10);
  } catch {
    return fallback;
  }
}

function addDaysFromTodayBolivia(days: number): string {
  const nowBoliviaMs = Date.now() - 4 * 60 * 60 * 1000 + days * 24 * 60 * 60 * 1000;
  return new Date(nowBoliviaMs).toISOString().slice(0, 10);
}

export function CuponesManager() {
  const [cupones, setCupones] = useState<Cupon[]>([]);
  const [usosHistorial, setUsosHistorial] = useState<UsoHistorialItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState<boolean>(false);
  const [vista, setVista] = useState<VistaAdmin>('cupones');

  // Formulario de generación
  const [modo, setModo] = useState<ModoCreacion>('lote');
  const [porcentaje, setPorcentaje] = useState<number>(10);
  const [cantidad, setCantidad] = useState<number>(6);
  const [prefijo, setPrefijo] = useState<string>('ZRN10');
  const [prefijoEditado, setPrefijoEditado] = useState<boolean>(false);
  const [codigoIndividual, setCodigoIndividual] = useState<string>(() =>
    generarCodigoCuponAleatorio('ZRN10', 5)
  );
  const [fechaExpiracion, setFechaExpiracion] = useState<string>(DEFAULT_CUPON_EXPIRACION_DATE);
  const [tipoUso, setTipoUso] = useState<TipoUso>('unico');
  const [usosMultiples, setUsosMultiples] = useState<number>(5);
  const [nota, setNota] = useState<string>('');

  // Último lote generado (para copiar rápido)
  const [recentGenerated, setRecentGenerated] = useState<Cupon[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Filtros de tabla
  const [search, setSearch] = useState<string>('');
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>('TODOS');
  const [porcentajeFiltro, setPorcentajeFiltro] = useState<number | 'TODOS'>('TODOS');

  // Modal edición de duración y límites
  const [editingCupon, setEditingCupon] = useState<Cupon | null>(null);
  const [editFechaInicio, setEditFechaInicio] = useState<string>('');
  const [editFechaExp, setEditFechaExp] = useState<string>(DEFAULT_CUPON_EXPIRACION_DATE);
  const [editTipoUso, setEditTipoUso] = useState<TipoUso>('unico');
  const [editUsosMax, setEditUsosMax] = useState<number>(1);
  const [editActivo, setEditActivo] = useState<boolean>(true);
  const [editNota, setEditNota] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  useBodyScrollLock(Boolean(editingCupon));

  const getToken = async (): Promise<string> => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  };

  const loadCupones = useCallback(async (explicitToken?: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const token = explicitToken || (await getToken());
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch('/api/admin/cupones', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'No se pudieron cargar los cupones.';
        setLoadError(msg);
        toast.error(msg);
        return;
      }
      setCupones(data.cupones || []);
      setUsosHistorial(data.usosHistorial || []);
    } catch (err) {
      console.error('Error cargando cupones:', err);
      const msg = 'Error de red al consultar cupones.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCupones();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        loadCupones(session.access_token);
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [loadCupones]);

  const handleSelectPorcentaje = (pct: number) => {
    setPorcentaje(pct);
    const nextPrefix = prefijoEditado ? prefijo : `ZRN${pct}`;
    if (!prefijoEditado) {
      setPrefijo(nextPrefix);
    }
    if (modo === 'individual') {
      setCodigoIndividual(generarCodigoCuponAleatorio(nextPrefix, 5));
    }
  };

  const handleChangePrefijo = (val: string) => {
    const upper = val.toUpperCase();
    setPrefijoEditado(true);
    setPrefijo(upper);
    if (modo === 'individual') {
      setCodigoIndividual(generarCodigoCuponAleatorio(upper || `ZRN${porcentaje}`, 5));
    }
  };

  const handleSwitchModo = (nextModo: ModoCreacion) => {
    setModo(nextModo);
    if (nextModo === 'individual') {
      setCodigoIndividual(generarCodigoCuponAleatorio(prefijo || `ZRN${porcentaje}`, 5));
    }
  };

  const handleCopyText = async (text: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(label || text);
      toast.success(label ? `Copiado: ${label}` : 'Códigos copiados al portapapeles.');
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      toast.error('No se pudo copiar al portapapeles.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;

    const usosMaximos =
      tipoUso === 'unico'
        ? 1
        : tipoUso === 'ilimitado'
        ? null
        : Math.max(1, Math.floor(Number(usosMultiples) || 1));

    setCreating(true);
    try {
      const token = await getToken();
      const payload =
        modo === 'lote'
          ? {
              modo: 'lote',
              porcentaje,
              cantidad,
              prefijo,
              fechaExpiracion,
              usosMaximos,
              nota,
            }
          : {
              modo: 'individual',
              codigo: codigoIndividual,
              porcentaje,
              fechaExpiracion,
              usosMaximos,
              nota,
            };

      const res = await fetch('/api/admin/cupones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.error || 'No se pudieron crear los cupones.');
        return;
      }

      const created: Cupon[] = data.cupones || [];
      setRecentGenerated(created);
      setCupones((prev) => [...created, ...prev]);
      if (modo === 'individual') {
        // Prepara automáticamente el siguiente código con el mismo formato común pero sufijo distinto
        setCodigoIndividual(generarCodigoCuponAleatorio(prefijo || `ZRN${porcentaje}`, 5));
      }
      toast.success(
        created.length === 1
          ? `Cupón ${created[0].codigo} (${created[0].porcentaje_descuento}%) creado.`
          : `${created.length} cupones del ${porcentaje}% generados correctamente.`
      );
    } catch (err) {
      console.error('Error creando cupones:', err);
      toast.error('Error de conexión al generar cupones.');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (cupon: Cupon) => {
    setEditingCupon(cupon);
    setEditFechaInicio(isoToBoliviaDateInput(cupon.fecha_inicio, addDaysFromTodayBolivia(0)));
    setEditFechaExp(isoToBoliviaDateInput(cupon.fecha_expiracion, DEFAULT_CUPON_EXPIRACION_DATE));
    if (cupon.usos_maximos === null) {
      setEditTipoUso('ilimitado');
      setEditUsosMax(Math.max(1, cupon.usos_actuales || 1));
    } else if (cupon.usos_maximos === 1) {
      setEditTipoUso('unico');
      setEditUsosMax(1);
    } else {
      setEditTipoUso('multiple');
      setEditUsosMax(cupon.usos_maximos);
    }
    setEditActivo(cupon.activo);
    setEditNota(cupon.nota || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCupon || savingEdit) return;

    const nextUsosMax =
      editTipoUso === 'unico'
        ? 1
        : editTipoUso === 'ilimitado'
        ? null
        : Math.max(editingCupon.usos_actuales || 1, Math.floor(Number(editUsosMax) || 1));

    setSavingEdit(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/cupones', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingCupon.id,
          activo: editActivo,
          fechaInicio: editFechaInicio,
          fechaExpiracion: editFechaExp,
          usosMaximos: nextUsosMax,
          nota: editNota,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.error || 'No se pudo guardar los cambios del cupón.');
        return;
      }

      setCupones((prev) => prev.map((c) => (c.id === editingCupon.id ? data.cupon : c)));
      setEditingCupon(null);
      toast.success(`Vigencia de ${data.cupon.codigo} actualizada.`);
    } catch (err) {
      console.error('Error guardando edición de cupón:', err);
      toast.error('Error de red al guardar cambios.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActivo = async (cupon: Cupon) => {
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/cupones', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: cupon.id, activo: !cupon.activo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.error || 'No se pudo actualizar el estado.');
        return;
      }
      setCupones((prev) => prev.map((c) => (c.id === cupon.id ? data.cupon : c)));
      toast.success(
        data.cupon.activo ? `Cupón ${cupon.codigo} activado.` : `Cupón ${cupon.codigo} desactivado.`
      );
    } catch (err) {
      console.error('Error actualizando cupón:', err);
      toast.error('Error de red al actualizar cupón.');
    }
  };

  const handleDelete = async (cupon: Cupon) => {
    const confirmMsg =
      cupon.usos_actuales > 0
        ? `El cupón "${cupon.codigo}" ya fue usado ${cupon.usos_actuales} vez/veces. ¿Eliminarlo de los cupones registrados? (Los pedidos anteriores conservarán su historial de descuento.)`
        : `¿Eliminar el cupón "${cupon.codigo}"? Esta acción no se puede deshacer.`;

    if (!confirm(confirmMsg)) {
      return;
    }

    try {
      const token = await getToken();
      const res = await fetch('/api/admin/cupones', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: cupon.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.message || data.error || 'No se pudo eliminar el cupón.');
        return;
      }
      setCupones((prev) => prev.filter((c) => c.id !== cupon.id));
      setRecentGenerated((prev) => prev.filter((c) => c.id !== cupon.id));
      toast.success(data.message || 'Cupón eliminado.');
    } catch (err) {
      console.error('Error eliminando cupón:', err);
      toast.error('Error de red al eliminar cupón.');
    }
  };

  const stats = useMemo(() => {
    let disponibles = 0;
    let usados = 0;
    let agotados = 0;
    let totalUsos = 0;

    for (const c of cupones) {
      const usos = c.usos_actuales || 0;
      totalUsos += usos;
      if (usos > 0) usados++;
      const st = getEstadoCupon(c);
      if (st === 'DISPONIBLE') disponibles++;
      else if (st === 'AGOTADO') agotados++;
    }

    return { disponibles, usados, agotados, totalUsos };
  }, [cupones]);

  const filteredCupones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cupones.filter((c) => {
      const st = getEstadoCupon(c);
      if (estadoFiltro === 'USADOS') {
        if ((c.usos_actuales || 0) <= 0) return false;
      } else if (estadoFiltro !== 'TODOS' && st !== estadoFiltro) {
        return false;
      }
      if (porcentajeFiltro !== 'TODOS' && c.porcentaje_descuento !== porcentajeFiltro) {
        return false;
      }
      if (q) {
        const matchCode = c.codigo.toLowerCase().includes(q);
        const matchNote = (c.nota || '').toLowerCase().includes(q);
        if (!matchCode && !matchNote) return false;
      }
      return true;
    });
  }, [cupones, search, estadoFiltro, porcentajeFiltro]);

  const filteredHistorial = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return usosHistorial;
    return usosHistorial.filter(
      (u) =>
        (u.cupon_codigo || '').toLowerCase().includes(q) ||
        (u.cliente_nombre || '').toLowerCase().includes(q) ||
        String(u.numero_orden || '').includes(q)
    );
  }, [usosHistorial, search]);

  return (
    <div className="flex flex-col gap-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-store-action" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-store-accent">
              PROMOCIONES & DESCUENTOS // CONTROL TOTAL
            </span>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold uppercase tracking-tight text-white mt-1">
            Gestión de Cupones
          </h1>
          <p className="font-body text-xs text-store-muted mt-1">
            Genera códigos por lote o individuales con formato común, edita su duración y controla los cupones ya usados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadCupones()}
          disabled={loading}
          className="px-4 py-2.5 rounded-none bg-store-panel hover:bg-store-panel border border-white/[0.08] text-xs font-mono uppercase tracking-wider text-white flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Error de carga explícito */}
      {loadError && (
        <div className="p-4 bg-store-action/20 border border-store-edge/50 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-store-accent">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-store-accent shrink-0" />
            <span>Error al cargar cupones: {loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadCupones()}
            className="px-3 py-1.5 bg-store-action text-white font-bold uppercase cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-store-raised border border-store-border p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-store-muted">
            Disponibles
          </span>
          <div className="font-price text-2xl font-bold text-store-accent mt-1">
            {stats.disponibles}
          </div>
        </div>
        <div className="bg-store-raised border border-store-border p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-store-muted">
            Cupones Usados
          </span>
          <div className="font-price text-2xl font-bold text-store-accent mt-1">
            {stats.usados}
          </div>
        </div>
        <div className="bg-store-raised border border-store-border p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-store-muted">
            Agotados (Límite)
          </span>
          <div className="font-price text-2xl font-bold text-store-muted mt-1">
            {stats.agotados}
          </div>
        </div>
        <div className="bg-store-raised border border-store-border p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-store-muted">
            Canjes Totales
          </span>
          <div className="font-price text-2xl font-bold text-store-accent mt-1">
            {stats.totalUsos}
          </div>
        </div>
      </div>

      {/* Generador de Cupones */}
      <section className="bg-store-raised border border-store-border p-5 sm:p-6 rounded-none space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-store-accent" />
            <h2 className="font-headline text-base font-bold uppercase tracking-wide text-white">
              Generador de Cupones
            </h2>
          </div>

          {/* Selector de Modo */}
          <div className="flex border border-store-border bg-store-surface">
            <button
              type="button"
              onClick={() => handleSwitchModo('lote')}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                modo === 'lote'
                  ? 'bg-store-action text-white font-bold'
                  : 'text-store-muted hover:text-white'
              }`}
            >
              Generar por Lote
            </button>
            <button
              type="button"
              onClick={() => handleSwitchModo('individual')}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                modo === 'individual'
                  ? 'bg-store-action text-white font-bold'
                  : 'text-store-muted hover:text-white'
              }`}
            >
              Individual (Formato Común)
            </button>
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Porcentaje de descuento */}
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                Descuento (%)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CUPON_PORCENTAJES_PRESET.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleSelectPorcentaje(pct)}
                    className={`px-3 py-2 text-xs font-mono font-bold rounded-none border cursor-pointer transition-colors ${
                      porcentaje === pct
                        ? 'bg-store-action text-white border-store-edge'
                        : 'bg-store-panel text-store-text border-store-border hover:border-store-edge'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={porcentaje}
                  onChange={(e) =>
                    handleSelectPorcentaje(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                  }
                  aria-label="Porcentaje personalizado"
                  className="w-16 px-2 py-2 text-xs font-mono text-center bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                />
              </div>
            </div>

            {/* Cantidad + Prefijo (Lote) o Prefijo común + Sufijo único (Individual) */}
            {modo === 'lote' ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="cupon-cantidad" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                    Cantidad (1-100)
                  </label>
                  <input
                    id="cupon-cantidad"
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={cantidad}
                    onChange={(e) => setCantidad(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cupon-prefijo" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                    Formato Base
                  </label>
                  <input
                    id="cupon-prefijo"
                    type="text"
                    maxLength={12}
                    value={prefijo}
                    onChange={(e) => handleChangePrefijo(e.target.value)}
                    placeholder="ZRNXX"
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2">
                <div className="col-span-2 space-y-1.5">
                  <label htmlFor="cupon-prefijo-ind" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                    Formato
                  </label>
                  <input
                    id="cupon-prefijo-ind"
                    type="text"
                    maxLength={12}
                    value={prefijo}
                    onChange={(e) => handleChangePrefijo(e.target.value)}
                    placeholder="ZRNXX"
                    className="w-full px-2.5 py-2 text-xs font-mono uppercase bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                  />
                </div>
                <div className="col-span-3 space-y-1.5">
                  <label htmlFor="cupon-codigo-manual" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                    Código Único
                  </label>
                  <div className="flex gap-1">
                    <input
                      id="cupon-codigo-manual"
                      type="text"
                      required
                      minLength={3}
                      maxLength={40}
                      value={codigoIndividual}
                      onChange={(e) => setCodigoIndividual(e.target.value.toUpperCase())}
                      placeholder="Ej: ZRNXX-XXXXX"
                      className="w-full px-2.5 py-2 text-xs font-mono uppercase bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCodigoIndividual(
                          generarCodigoCuponAleatorio(prefijo || `ZRN${porcentaje}`, 5)
                        )
                      }
                      title="Generar nuevo sufijo único manteniendo el formato común"
                      className="px-2.5 py-2 bg-store-panel hover:bg-store-action border border-store-border text-white cursor-pointer shrink-0"
                    >
                      <Dices className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Fecha de expiración */}
            <div className="space-y-1.5">
              <label htmlFor="cupon-expiracion" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                Válido Hasta
              </label>
              <input
                id="cupon-expiracion"
                type="date"
                required
                value={fechaExpiracion}
                onChange={(e) => setFechaExpiracion(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
              />
            </div>

            {/* Límite de usos */}
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                Límite de Usos
              </label>
              <div className="flex gap-2">
                <select
                  value={tipoUso}
                  onChange={(e) => setTipoUso(e.target.value as TipoUso)}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                >
                  <option value="unico">1 uso por código</option>
                  <option value="multiple">Múltiples usos</option>
                  <option value="ilimitado">Ilimitado</option>
                </select>
                {tipoUso === 'multiple' && (
                  <input
                    type="number"
                    min={2}
                    max={10000}
                    value={usosMultiples}
                    onChange={(e) => setUsosMultiples(Math.max(2, Number(e.target.value) || 2))}
                    className="w-20 px-2 py-2 text-xs font-mono text-center bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="cupon-nota" className="block font-mono text-[11px] uppercase tracking-wider text-store-muted">
                Nota / Campaña (Opcional)
              </label>
              <input
                id="cupon-nota"
                type="text"
                maxLength={120}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder={`Ej: Cupón ${porcentaje}% campaña temporal`}
                className="w-full px-3 py-2 text-xs font-body bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 rounded-none bg-store-action hover:bg-store-action disabled:opacity-60 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>
                {creating
                  ? 'Generando...'
                  : modo === 'lote'
                  ? `Generar ${cantidad} Cupón(es)`
                  : 'Crear Cupón Único'}
              </span>
            </button>
          </div>
        </form>

        {/* Resultados recién generados */}
        {recentGenerated.length > 0 && (
          <div className="p-4 bg-store-surface border border-store-edge/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold uppercase text-store-accent">
                ✓ {recentGenerated.length} código(s) listos ({recentGenerated[0].porcentaje_descuento}% OFF hasta{' '}
                {formatFechaCorta(recentGenerated[0].fecha_expiracion)})
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    recentGenerated.map((c) => c.codigo).join('\n'),
                    `${recentGenerated.length} códigos`
                  )
                }
                className="px-3 py-1.5 text-[11px] font-mono font-bold uppercase bg-store-panel hover:bg-store-action text-white border border-store-border flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Todos</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {recentGenerated.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleCopyText(c.codigo, c.codigo)}
                  className="px-2.5 py-1 text-xs font-mono font-bold bg-store-raised hover:border-store-edge border border-store-border text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{c.codigo}</span>
                  {copiedCode === c.codigo ? (
                    <Check className="w-3 h-3 text-store-accent" />
                  ) : (
                    <Copy className="w-3 h-3 text-store-muted" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Sección Principal: Cupones Registrados vs Historial de Usados */}
      <section className="bg-store-raised border border-store-border p-5 sm:p-6 rounded-none space-y-4">
        {/* Selector de Vista + Buscador */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div className="flex border border-store-border bg-store-surface self-start">
            <button
              type="button"
              onClick={() => setVista('cupones')}
              className={`px-4 py-2 text-xs font-mono uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors ${
                vista === 'cupones'
                  ? 'bg-store-action text-white font-bold'
                  : 'text-store-muted hover:text-white'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>Cupones Registrados ({cupones.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setVista('historial')}
              className={`px-4 py-2 text-xs font-mono uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors ${
                vista === 'historial'
                  ? 'bg-store-action text-white font-bold'
                  : 'text-store-muted hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Historial de Usados ({usosHistorial.length})</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-store-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={vista === 'cupones' ? 'Buscar código o nota...' : 'Buscar código, pedido o cliente...'}
              className="pl-8 pr-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge w-full sm:w-64"
            />
          </div>
        </div>

        {vista === 'cupones' ? (
          <>
            {/* Barra de Filtros */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['TODOS', 'DISPONIBLE', 'USADOS', 'AGOTADO', 'EXPIRADO', 'INACTIVO'] as const).map(
                  (est) => (
                    <button
                      key={est}
                      type="button"
                      onClick={() => setEstadoFiltro(est)}
                      className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider border cursor-pointer transition-colors ${
                        estadoFiltro === est
                          ? 'bg-store-action text-white border-store-edge font-bold'
                          : 'bg-store-panel text-store-muted border-store-border hover:text-white'
                      }`}
                    >
                      {est}
                    </button>
                  )
                )}
              </div>

              <select
                value={porcentajeFiltro}
                onChange={(e) =>
                  setPorcentajeFiltro(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
                }
                aria-label="Filtrar por porcentaje"
                className="px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge self-start lg:self-auto"
              >
                <option value="TODOS">Todos los %</option>
                {CUPON_PORCENTAJES_PRESET.map((p) => (
                  <option key={p} value={p}>
                    {p}% OFF
                  </option>
                ))}
              </select>
            </div>

            {/* Tabla de Cupones Registrados */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-store-border text-[10px] font-mono uppercase tracking-wider text-store-muted">
                    <th className="py-3 px-3">Código</th>
                    <th className="py-3 px-3">Descuento</th>
                    <th className="py-3 px-3">Usos</th>
                    <th className="py-3 px-3">Vigencia</th>
                    <th className="py-3 px-3">Estado</th>
                    <th className="py-3 px-3 hidden md:table-cell">Nota</th>
                    <th className="py-3 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-store-border/60 text-xs font-mono">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-store-muted">
                        Cargando cupones...
                      </td>
                    </tr>
                  ) : filteredCupones.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-store-muted">
                        <div className="flex flex-col items-center gap-2">
                          <Ticket className="w-6 h-6 text-store-accent" />
                          <span>No hay cupones que coincidan con el filtro actual.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredCupones.map((c) => {
                      const estado = getEstadoCupon(c);
                      return (
                        <tr key={c.id} className="hover:bg-store-panel/50 transition-colors">
                          <td className="py-3 px-3 font-bold text-white whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>{c.codigo}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(c.codigo, c.codigo)}
                                title="Copiar código"
                                className="text-store-muted hover:text-white cursor-pointer"
                              >
                                {copiedCode === c.codigo ? (
                                  <Check className="w-3.5 h-3.5 text-store-accent" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 bg-store-action text-white font-bold text-[11px]">
                              -{c.porcentaje_descuento}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-store-text whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>
                                {c.usos_actuales} / {c.usos_maximos === null ? '∞' : c.usos_maximos}
                              </span>
                              {c.usos_actuales > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] uppercase bg-store-panel/70 text-store-accent border border-store-edge/40">
                                  Usado
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-store-muted whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              title="Editar duración del cupón"
                              className="inline-flex items-center gap-1.5 hover:text-white cursor-pointer underline decoration-dotted underline-offset-4"
                            >
                              <Calendar className="w-3 h-3 text-store-accent" />
                              <span>
                                {formatFechaCorta(c.fecha_inicio)} → {formatFechaCorta(c.fecha_expiracion)}
                              </span>
                            </button>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                                estado === 'DISPONIBLE'
                                  ? 'bg-store-panel/70 text-store-accent border-store-edge/40'
                                  : estado === 'AGOTADO'
                                  ? 'bg-store-panel/70 text-store-accent border-store-edge/40'
                                  : 'bg-store-panel text-store-muted border-store-border'
                              }`}
                            >
                              {estado}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-store-muted hidden md:table-cell max-w-[200px] truncate">
                            {c.nota || '—'}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                title="Editar duración y límites"
                                className="p-1.5 bg-store-panel hover:bg-store-panel border border-store-border text-store-muted hover:text-white cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActivo(c)}
                                title={c.activo ? 'Desactivar cupón' : 'Activar cupón'}
                                className="p-1.5 bg-store-panel hover:bg-store-panel border border-store-border text-store-muted hover:text-white cursor-pointer"
                              >
                                <Power className={`w-3.5 h-3.5 ${c.activo ? 'text-store-accent' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(c)}
                                title="Eliminar cupón"
                                className="p-1.5 bg-store-panel hover:bg-store-action border border-store-border text-store-muted hover:text-white cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Tabla de Historial de Cupones Usados */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-store-border text-[10px] font-mono uppercase tracking-wider text-store-muted">
                  <th className="py-3 px-3">Cupón Usado</th>
                  <th className="py-3 px-3">Pedido</th>
                  <th className="py-3 px-3">Cliente</th>
                  <th className="py-3 px-3">Fecha Canje</th>
                  <th className="py-3 px-3">Subtotal</th>
                  <th className="py-3 px-3">Descuento</th>
                  <th className="py-3 px-3">Total Final</th>
                  <th className="py-3 px-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-store-border/60 text-xs font-mono">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-store-muted">
                      Cargando historial de usos...
                    </td>
                  </tr>
                ) : filteredHistorial.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-store-muted">
                      <div className="flex flex-col items-center gap-2">
                        <History className="w-6 h-6 text-store-accent" />
                        <span>Todavía no se han canjeado cupones en pedidos.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredHistorial.map((item) => (
                    <tr key={item.id} className="hover:bg-store-panel/50 transition-colors">
                      <td className="py-3 px-3 font-bold text-white whitespace-nowrap">
                        <span className="px-2 py-0.5 bg-store-action text-white text-[11px]">
                          {item.cupon_codigo || 'CUPÓN'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-white whitespace-nowrap">
                        #{String(item.numero_orden || 0).padStart(4, '0')}
                      </td>
                      <td className="py-3 px-3 text-store-text max-w-[180px] truncate">
                        {item.cliente_nombre || 'Consulta Web'}
                      </td>
                      <td className="py-3 px-3 text-store-muted whitespace-nowrap">
                        {formatFechaHora(item.created_at)}
                      </td>
                      <td className="py-3 px-3 text-store-muted whitespace-nowrap">
                        Bs {Number(item.subtotal || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-store-accent font-bold whitespace-nowrap">
                        -Bs {Number(item.descuento || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-white font-bold whitespace-nowrap">
                        Bs {Number(item.total || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 text-[10px] uppercase bg-store-panel border border-store-border text-store-muted">
                          {item.estado}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal de Edición de Duración y Límites */}
      {editingCupon && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Editar cupón ${editingCupon.codigo}`}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setEditingCupon(null)}
          >
            <div
              className="w-full max-w-lg bg-store-raised border border-store-border p-6 rounded-none shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-store-accent">
                    EDITAR DURACIÓN Y CONTROL
                  </span>
                  <h3 className="font-headline text-lg font-bold text-white mt-0.5">
                    {editingCupon.codigo}{' '}
                    <span className="text-store-accent font-mono text-sm">
                      (-{editingCupon.porcentaje_descuento}%)
                    </span>
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCupon(null)}
                  aria-label="Cerrar modal"
                  className="w-8 h-8 flex items-center justify-center text-store-muted hover:text-white border border-store-border cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="edit-inicio" className="block font-mono text-[11px] uppercase text-store-muted">
                      Válido Desde
                    </label>
                    <input
                      id="edit-inicio"
                      type="date"
                      required
                      value={editFechaInicio}
                      onChange={(e) => setEditFechaInicio(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="edit-exp" className="block font-mono text-[11px] uppercase text-store-muted">
                      Válido Hasta
                    </label>
                    <input
                      id="edit-exp"
                      type="date"
                      required
                      value={editFechaExp}
                      onChange={(e) => setEditFechaExp(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                    />
                  </div>
                </div>

                {/* Atajos rápidos de duración */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] uppercase text-store-muted">
                    Atajos duración:
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditFechaExp(addDaysFromTodayBolivia(7))}
                    className="px-2.5 py-1 text-[11px] font-mono bg-store-panel hover:bg-store-action text-white border border-store-border cursor-pointer"
                  >
                    +7 días
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditFechaExp(addDaysFromTodayBolivia(30))}
                    className="px-2.5 py-1 text-[11px] font-mono bg-store-panel hover:bg-store-action text-white border border-store-border cursor-pointer"
                  >
                    +30 días
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditFechaExp(DEFAULT_CUPON_EXPIRACION_DATE)}
                    className="px-2.5 py-1 text-[11px] font-mono bg-store-panel hover:bg-store-action text-white border border-store-border cursor-pointer"
                  >
                    31/12/2026
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase text-store-muted">
                      Límite de Usos (Usados: {editingCupon.usos_actuales})
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={editTipoUso}
                        onChange={(e) => setEditTipoUso(e.target.value as TipoUso)}
                        className="flex-1 px-3 py-2 text-xs font-mono bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                      >
                        {editingCupon.usos_actuales <= 1 && (
                          <option value="unico">1 uso (único)</option>
                        )}
                        <option value="multiple">Múltiples usos</option>
                        <option value="ilimitado">Ilimitado</option>
                      </select>
                      {editTipoUso === 'multiple' && (
                        <input
                          type="number"
                          min={Math.max(2, editingCupon.usos_actuales)}
                          max={10000}
                          value={editUsosMax}
                          onChange={(e) =>
                            setEditUsosMax(
                              Math.max(editingCupon.usos_actuales || 2, Number(e.target.value) || 2)
                            )
                          }
                          className="w-20 px-2 py-2 text-xs font-mono text-center bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase text-store-muted">
                      Estado
                    </label>
                    <label className="flex items-center gap-2.5 px-3 py-2 bg-store-surface border border-store-border cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editActivo}
                        onChange={(e) => setEditActivo(e.target.checked)}
                        className="w-4 h-4 accent-store-action cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white">
                        {editActivo ? 'Cupón Activo' : 'Cupón Desactivado'}
                      </span>
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-nota" className="block font-mono text-[11px] uppercase text-store-muted">
                    Nota
                  </label>
                  <input
                    id="edit-nota"
                    type="text"
                    maxLength={120}
                    value={editNota}
                    onChange={(e) => setEditNota(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-body bg-store-surface border border-store-border text-white rounded-none focus:outline-none focus:border-store-edge"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setEditingCupon(null)}
                    className="px-4 py-2 text-xs font-mono uppercase bg-store-panel text-store-muted hover:text-white border border-store-border cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-5 py-2 text-xs font-mono font-bold uppercase bg-store-action hover:bg-store-action text-white cursor-pointer disabled:opacity-60"
                  >
                    {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
