import React, { useState, useEffect } from 'react';
import { toast } from '@/lib/toast';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';

export interface PendingOrder {
  id: string;
  orderNumber: string;
  clientName: string;
  timeAgo: string;
  paymentMethod: string;
  itemsSummary: string;
  total: number;
}

export function PedidosPendientes() {
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadPendingOrders() {
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase
          .from('pedido')
          .select(`
            id,
            numero_orden,
            cliente_nombre,
            created_at,
            total,
            observacion,
            detalle_pedido (
              cantidad,
              precio_unitario,
              producto:producto_id (nombre)
            )
          `)
          .eq('estado', 'PENDIENTE')
          .order('created_at', { ascending: false })
          .limit(10);

        if (error) {
          console.error('Error fetching pending orders:', error);
          setLoading(false);
          return;
        }

        if (data && data.length > 0) {
          const mapped: PendingOrder[] = data.map((p: any) => {
            const count = p.detalle_pedido?.length || 0;
            const summary = p.detalle_pedido && p.detalle_pedido.length > 0
              ? p.detalle_pedido.map((d: any) => `${d.cantidad}x ${d.producto?.nombre || 'Producto'}`).join(', ')
              : 'Sin detalles de items';

            const createdDate = new Date(p.created_at);
            const diffMin = Math.max(1, Math.floor((Date.now() - createdDate.getTime()) / 60000));
            const timeAgo = diffMin < 60 ? `Hace ${diffMin} min` : `Hace ${Math.floor(diffMin / 60)}h`;

            return {
              id: p.id,
              orderNumber: `#${String(p.numero_orden || '---').padStart(4, '0')}`,
              clientName: p.cliente_nombre || 'Cliente Particular',
              timeAgo,
              paymentMethod: p.observacion?.includes('QR') ? 'QR Simple' : 'Transferencia / Efectivo',
              itemsSummary: `${count} item(s): ${summary}`,
              total: Number(p.total) || 0,
            };
          });
          setOrders(mapped);
        } else {
          setOrders([]);
        }
      } catch (err) {
        console.error('Failed to load pending orders:', err);
      } finally {
        setLoading(false);
      }
    }

    loadPendingOrders();
  }, []);

  const handleConfirm = async (order: PendingOrder) => {
    try {
      if (isSupabaseConfigured) {
        await supabase
          .from('pedido')
          .update({ estado: 'CONFIRMADO' })
          .eq('id', order.id);
      }
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      toast.success(`Pedido ${order.orderNumber} confirmado`, {
        description: `Cliente: ${order.clientName} • Total: Bs ${order.total.toFixed(2)}`,
      });
    } catch (err) {
      toast.error('Error al confirmar pedido');
    }
  };

  const handleReject = async (order: PendingOrder) => {
    if (confirm(`¿Rechazar y liberar stock para el pedido ${order.orderNumber}?`)) {
      try {
        if (isSupabaseConfigured) {
          await supabase
            .from('pedido')
            .update({ estado: 'CANCELADO' })
            .eq('id', order.id);
        }
        setOrders((prev) => prev.filter((o) => o.id !== order.id));
        toast.info(`Pedido ${order.orderNumber} cancelado`);
      } catch (err) {
        toast.error('Error al cancelar pedido');
      }
    }
  };

  return (
    <section className="relative w-full rounded-none bg-store-panel/90 backdrop-blur-xl p-6 border border-white/[0.08] shadow-xl overflow-hidden">
      {/* Indicador sutil carmesí superior */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-store-action via-store-action to-transparent"></div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-store-action/15 text-store-accent flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px]">notifications_active</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-base font-bold text-store-text uppercase tracking-tight">
                Pedidos Pendientes por Revisar
              </h2>
              <span className="px-2.5 py-0.5 rounded-none bg-store-action text-white font-mono text-[10px] tracking-wider font-bold shadow-none">
                {orders.length} PENDIENTES
              </span>
            </div>
            <p className="text-xs font-mono text-store-muted">
              Confirmar antes de las 18:00 para despacho express local en La Paz, Cochabamba y Santa Cruz.
            </p>
          </div>
        </div>

        <a
          href="/admin/pedidos"
          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-store-accent hover:text-store-accent transition-colors"
        >
          <span>Ver todos los pedidos</span>
          <span>→</span>
        </a>
      </div>

      {/* Lista de Pedidos */}
      <div className="grid grid-cols-1 gap-3">
        {loading ? (
          <div className="text-center py-8 text-xs font-mono text-store-muted animate-pulse">
            Consultando estado de pedidos en tiempo real...
          </div>
        ) : orders.length > 0 ? (
          orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-none bg-store-panel hover:bg-store-panel transition-all border border-white/[0.04]"
            >
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-none bg-store-raised shrink-0 flex items-center justify-center font-mono font-bold text-store-accent text-sm border border-white/[0.06]">
                  {order.orderNumber}
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-white">
                      {order.clientName}
                    </span>
                    <span className="text-store-muted text-xs font-mono">•</span>
                    <span className="text-xs font-mono text-store-accent">{order.timeAgo}</span>
                    <span className="px-2 py-0.5 rounded-none bg-store-raised text-[10px] font-mono text-store-accent uppercase border border-white/[0.04]">
                      {order.paymentMethod}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-store-muted truncate mt-0.5">
                    {order.itemsSummary}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/[0.04]">
                <div className="flex flex-col text-left lg:text-right">
                  <span className="text-[10px] font-mono text-store-muted uppercase tracking-wider">
                    Total Orden
                  </span>
                  <span className="font-mono text-base font-bold text-white tracking-tight">
                    Bs {order.total.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirm(order)}
                    className="px-4 py-1.5 rounded-none bg-store-action hover:bg-store-action-hover text-white font-mono text-xs uppercase tracking-wider font-bold shadow-none transition-all cursor-pointer"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(order)}
                    title="Rechazar pedido"
                    className="w-8 h-8 rounded-none bg-store-raised hover:bg-store-action text-store-muted hover:text-white flex items-center justify-center transition-colors cursor-pointer border border-white/[0.06]"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-10 px-4 rounded-none bg-store-raised/50 border border-dashed border-white/[0.06] flex flex-col items-center justify-center gap-2">
            <span className="material-symbols-outlined text-store-muted text-[28px]">verified</span>
            <span className="text-xs font-mono text-store-accent font-bold uppercase tracking-wider">
              Al día: No hay pedidos pendientes por revisar
            </span>
            <span className="text-[11px] font-mono text-store-muted">
              Los pedidos realizados en la tienda se sincronizarán aquí inmediatamente.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
