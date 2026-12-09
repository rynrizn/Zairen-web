import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../../../lib/supabase';
import type { Cupon } from '../../../types/database';
import {
  CUPON_PORCENTAJES_PRESET,
  DEFAULT_CUPON_EXPIRACION_DATE,
} from '../../../lib/cupones';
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
} from 'lucide-react';

type EstadoCupon = 'DISPONIBLE' | 'AGOTADO' | 'EXPIRADO' | 'INACTIVO';
type ModoCreacion = 'lote' | 'individual';
type TipoUso = 'unico' | 'multiple' | 'ilimitado';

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

export function CuponesManager() {
  const [cupones, setCupones] = useState<Cupon[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [creating, setCreating] = useState<boolean>(false);

  // Formulario de generación
  const [modo, setModo] = useState<ModoCreacion>('lote');
  const [porcentaje, setPorcentaje] = useState<number>(10);
  const [cantidad, setCantidad] = useState<number>(6);
  const [prefijo, setPrefijo] = useState<string>('ZRN10');
  const [prefijoEditado, setPrefijoEditado] = useState<boolean>(false);
  const [codigoManual, setCodigoManual] = useState<string>('');
  const [fechaExpiracion, setFechaExpiracion] = useState<string>(DEFAULT_CUPON_EXPIRACION_DATE);
  const [tipoUso, setTipoUso] = useState<TipoUso>('unico');
  const [usosMultiples, setUsosMultiples] = useState<number>(5);
  const [nota, setNota] = useState<string>('');

  // Último lote generado (para copiar rápido)
  const [recentGenerated, setRecentGenerated] = useState<Cupon[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Filtros de tabla
  const [search, setSearch] = useState<string>('');
  const [estadoFiltro, setEstadoFiltro] = useState<'TODOS' | EstadoCupon>('TODOS');
  const [porcentajeFiltro, setPorcentajeFiltro] = useState<number | 'TODOS'>('TODOS');

  const getToken = async (): Promise<string> => {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  };

  const loadCupones = async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch('/api/admin/cupones', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.error || 'No se pudieron cargar los cupones.');
        return;
      }
      setCupones(data.cupones || []);
    } catch (err) {
      console.error('Error cargando cupones:', err);
      toast.error('Error de red al consultar cupones.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCupones();
  }, []);

  const handleSelectPorcentaje = (pct: number) => {
    setPorcentaje(pct);
    if (!prefijoEditado) {
      setPrefijo(`ZRN${pct}`);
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
              codigo: codigoManual,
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
        setCodigoManual('');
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
    if (!confirm(`¿Eliminar el cupón "${cupon.codigo}"? Esta acción no se puede deshacer.`)) {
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
    let agotados = 0;
    let inactivosOExpirados = 0;
    let totalUsos = 0;

    for (const c of cupones) {
      totalUsos += c.usos_actuales || 0;
      const st = getEstadoCupon(c);
      if (st === 'DISPONIBLE') disponibles++;
      else if (st === 'AGOTADO') agotados++;
      else inactivosOExpirados++;
    }

    return { disponibles, agotados, inactivosOExpirados, totalUsos };
  }, [cupones]);

  const filteredCupones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cupones.filter((c) => {
      const st = getEstadoCupon(c);
      if (estadoFiltro !== 'TODOS' && st !== estadoFiltro) return false;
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

  return (
    <div className="flex flex-col gap-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-[#dc143c]" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#ffb3b3]">
              PROMOCIONES & DESCUENTOS // TEMPORAL 2026
            </span>
          </div>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold uppercase tracking-tight text-white mt-1">
            Gestión de Cupones
          </h1>
          <p className="font-body text-xs text-[#8F8F8C] mt-1">
            Genera lotes temporales (5%, 10%, 15%, 20%) válidos hasta el 31/12/2026 con redondeo al entero superior.
          </p>
        </div>

        <button
          type="button"
          onClick={loadCupones}
          disabled={loading}
          className="px-4 py-2.5 rounded-none bg-[#1c1b1b] hover:bg-[#201f1f] border border-white/[0.08] text-xs font-mono uppercase tracking-wider text-white flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#201f1f] p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#ac8888]">
            Disponibles
          </span>
          <div className="font-price text-2xl font-bold text-emerald-400 mt-1">
            {stats.disponibles}
          </div>
        </div>
        <div className="bg-[#141416] border border-[#201f1f] p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#ac8888]">
            Agotados
          </span>
          <div className="font-price text-2xl font-bold text-amber-400 mt-1">
            {stats.agotados}
          </div>
        </div>
        <div className="bg-[#141416] border border-[#201f1f] p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#ac8888]">
            Expirados / Inactivos
          </span>
          <div className="font-price text-2xl font-bold text-[#8F8F8C] mt-1">
            {stats.inactivosOExpirados}
          </div>
        </div>
        <div className="bg-[#141416] border border-[#201f1f] p-4 rounded-none">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#ac8888]">
            Canjes Totales
          </span>
          <div className="font-price text-2xl font-bold text-[#dc143c] mt-1">
            {stats.totalUsos}
          </div>
        </div>
      </div>

      {/* Generador de Cupones */}
      <section className="bg-[#141416] border border-[#201f1f] p-5 sm:p-6 rounded-none space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#dc143c]" />
            <h2 className="font-headline text-base font-bold uppercase tracking-wide text-white">
              Generador Rápido de Cupones
            </h2>
          </div>

          {/* Selector de Modo */}
          <div className="flex border border-[#201f1f] bg-[#0A0A0A]">
            <button
              type="button"
              onClick={() => setModo('lote')}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                modo === 'lote'
                  ? 'bg-[#dc143c] text-white font-bold'
                  : 'text-[#8F8F8C] hover:text-white'
              }`}
            >
              Generar por Lote
            </button>
            <button
              type="button"
              onClick={() => setModo('individual')}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider cursor-pointer transition-colors ${
                modo === 'individual'
                  ? 'bg-[#dc143c] text-white font-bold'
                  : 'text-[#8F8F8C] hover:text-white'
              }`}
            >
              Código Manual
            </button>
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Porcentaje de descuento */}
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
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
                        ? 'bg-[#dc143c] text-white border-[#dc143c]'
                        : 'bg-[#1c1b1b] text-[#FAF9F6] border-[#201f1f] hover:border-[#dc143c]'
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
                  onChange={(e) => setPorcentaje(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                  aria-label="Porcentaje personalizado"
                  className="w-16 px-2 py-2 text-xs font-mono text-center bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
                />
              </div>
            </div>

            {/* Cantidad (Lote) o Código (Manual) */}
            {modo === 'lote' ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="cupon-cantidad" className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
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
                    className="w-full px-3 py-2 text-xs font-mono bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cupon-prefijo" className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
                    Prefijo
                  </label>
                  <input
                    id="cupon-prefijo"
                    type="text"
                    maxLength={12}
                    value={prefijo}
                    onChange={(e) => {
                      setPrefijoEditado(true);
                      setPrefijo(e.target.value.toUpperCase());
                    }}
                    placeholder="ZRN10"
                    className="w-full px-3 py-2 text-xs font-mono uppercase bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="cupon-codigo-manual" className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
                  Código Personalizado
                </label>
                <input
                  id="cupon-codigo-manual"
                  type="text"
                  required
                  minLength={3}
                  maxLength={40}
                  value={codigoManual}
                  onChange={(e) => setCodigoManual(e.target.value.toUpperCase())}
                  placeholder="Ej: ZAIREN-DROP10"
                  className="w-full px-3 py-2 text-xs font-mono uppercase bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
                />
              </div>
            )}

            {/* Fecha de expiración */}
            <div className="space-y-1.5">
              <label htmlFor="cupon-expiracion" className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
                Válido Hasta
              </label>
              <input
                id="cupon-expiracion"
                type="date"
                required
                value={fechaExpiracion}
                onChange={(e) => setFechaExpiracion(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
              />
            </div>

            {/* Límite de usos */}
            <div className="space-y-1.5">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
                Límite de Usos
              </label>
              <div className="flex gap-2">
                <select
                  value={tipoUso}
                  onChange={(e) => setTipoUso(e.target.value as TipoUso)}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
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
                    className="w-20 px-2 py-2 text-xs font-mono text-center bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label htmlFor="cupon-nota" className="block font-mono text-[11px] uppercase tracking-wider text-[#ac8888]">
                Nota / Campaña (Opcional)
              </label>
              <input
                id="cupon-nota"
                type="text"
                maxLength={120}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder={`Ej: Lote ${porcentaje}% válido hasta fin de año`}
                className="w-full px-3 py-2 text-xs font-body bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 rounded-none bg-[#dc143c] hover:bg-[#b01030] disabled:opacity-60 text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>
                {creating
                  ? 'Generando...'
                  : modo === 'lote'
                  ? `Generar ${cantidad} Cupón(es)`
                  : 'Crear Cupón'}
              </span>
            </button>
          </div>
        </form>

        {/* Resultados recién generados */}
        {recentGenerated.length > 0 && (
          <div className="p-4 bg-[#0A0A0A] border border-emerald-700/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold uppercase text-emerald-400">
                ✓ {recentGenerated.length} código(s) listos para compartir ({recentGenerated[0].porcentaje_descuento}% OFF hasta {formatFechaCorta(recentGenerated[0].fecha_expiracion)})
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyText(
                    recentGenerated.map((c) => c.codigo).join('\n'),
                    `${recentGenerated.length} códigos`
                  )
                }
                className="px-3 py-1.5 text-[11px] font-mono font-bold uppercase bg-[#1c1b1b] hover:bg-[#dc143c] text-white border border-[#201f1f] flex items-center gap-1.5 cursor-pointer"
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
                  className="px-2.5 py-1 text-xs font-mono font-bold bg-[#141416] hover:border-[#dc143c] border border-[#201f1f] text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{c.codigo}</span>
                  {copiedCode === c.codigo ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-[#8F8F8C]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Tabla de Cupones */}
      <section className="bg-[#141416] border border-[#201f1f] p-5 sm:p-6 rounded-none space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Filtro Estado */}
          <div className="flex flex-wrap gap-1.5">
            {(['TODOS', 'DISPONIBLE', 'AGOTADO', 'EXPIRADO', 'INACTIVO'] as const).map((est) => (
              <button
                key={est}
                type="button"
                onClick={() => setEstadoFiltro(est)}
                className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider border cursor-pointer transition-colors ${
                  estadoFiltro === est
                    ? 'bg-[#dc143c] text-white border-[#dc143c] font-bold'
                    : 'bg-[#1c1b1b] text-[#8F8F8C] border-[#201f1f] hover:text-white'
                }`}
              >
                {est}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro Porcentaje */}
            <select
              value={porcentajeFiltro}
              onChange={(e) =>
                setPorcentajeFiltro(e.target.value === 'TODOS' ? 'TODOS' : Number(e.target.value))
              }
              aria-label="Filtrar por porcentaje"
              className="px-3 py-2 text-xs font-mono bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c]"
            >
              <option value="TODOS">Todos los %</option>
              {CUPON_PORCENTAJES_PRESET.map((p) => (
                <option key={p} value={p}>
                  {p}% OFF
                </option>
              ))}
            </select>

            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8F8F8C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar código o nota..."
                className="pl-8 pr-3 py-2 text-xs font-mono bg-[#0A0A0A] border border-[#201f1f] text-white rounded-none focus:outline-none focus:border-[#dc143c] w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#201f1f] text-[10px] font-mono uppercase tracking-wider text-[#ac8888]">
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Descuento</th>
                <th className="py-3 px-3">Usos</th>
                <th className="py-3 px-3">Expira</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-3 hidden md:table-cell">Nota</th>
                <th className="py-3 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#201f1f]/60 text-xs font-mono">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#8F8F8C]">
                    Cargando cupones...
                  </td>
                </tr>
              ) : filteredCupones.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#8F8F8C]">
                    <div className="flex flex-col items-center gap-2">
                      <Ticket className="w-6 h-6 text-[#dc143c]" />
                      <span>No hay cupones que coincidan con el filtro actual.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCupones.map((c) => {
                  const estado = getEstadoCupon(c);
                  return (
                    <tr key={c.id} className="hover:bg-[#1c1b1b]/50 transition-colors">
                      <td className="py-3 px-3 font-bold text-white whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{c.codigo}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(c.codigo, c.codigo)}
                            title="Copiar código"
                            className="text-[#8F8F8C] hover:text-white cursor-pointer"
                          >
                            {copiedCode === c.codigo ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 bg-[#dc143c] text-white font-bold text-[11px]">
                          -{c.porcentaje_descuento}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#FAF9F6] whitespace-nowrap">
                        {c.usos_actuales} / {c.usos_maximos === null ? '∞' : c.usos_maximos}
                      </td>
                      <td className="py-3 px-3 text-[#ac8888] whitespace-nowrap">
                        {formatFechaCorta(c.fecha_expiracion)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                            estado === 'DISPONIBLE'
                              ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/40'
                              : estado === 'AGOTADO'
                              ? 'bg-amber-950/70 text-amber-300 border-amber-700/40'
                              : 'bg-[#1c1b1b] text-[#8F8F8C] border-[#201f1f]'
                          }`}
                        >
                          {estado}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#8F8F8C] hidden md:table-cell max-w-[220px] truncate">
                        {c.nota || '—'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActivo(c)}
                            title={c.activo ? 'Desactivar cupón' : 'Activar cupón'}
                            className="p-1.5 bg-[#1c1b1b] hover:bg-[#201f1f] border border-[#201f1f] text-[#ac8888] hover:text-white cursor-pointer"
                          >
                            <Power className={`w-3.5 h-3.5 ${c.activo ? 'text-emerald-400' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c)}
                            title="Eliminar cupón sin usos"
                            disabled={c.usos_actuales > 0}
                            className={`p-1.5 border border-[#201f1f] ${
                              c.usos_actuales > 0
                                ? 'bg-[#141416] text-white/20 cursor-not-allowed'
                                : 'bg-[#1c1b1b] hover:bg-[#dc143c] text-[#ac8888] hover:text-white cursor-pointer'
                            }`}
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
      </section>
    </div>
  );
}
