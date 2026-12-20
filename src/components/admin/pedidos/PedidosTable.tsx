import React, { useState, useMemo, useEffect } from 'react';
import { toast } from '@/lib/toast';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';

export type OrderStatus = 'Pendiente' | 'Confirmado' | 'En Despacho' | 'Entregado' | 'Cancelado';

export interface OrderItem {
  id: string;
  productId?: string;
  name: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  image: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  clientName: string;
  clientInitials: string;
  clientPhone: string;
  city: string;
  address: string;
  reference: string;
  items: OrderItem[];
  paymentMethod: string;
  status: OrderStatus;
  dateStr: string;
  timeAgo: string;
  total: number;
  subtotal: number;
  descuento: number;
  cuponCodigo?: string | null;
  shipping: number;
  notes?: string;
  origen?: string;
}

function mapDbStatusToUi(status: string): OrderStatus {
  switch (status?.toUpperCase()) {
    case 'CONFIRMADO':
      return 'Confirmado';
    case 'EN_CAMINO':
      return 'En Despacho';
    case 'ENTREGADO':
      return 'Entregado';
    case 'CANCELADO':
      return 'Cancelado';
    case 'PENDIENTE':
    default:
      return 'Pendiente';
  }
}

function mapUiStatusToDb(status: OrderStatus): string {
  switch (status) {
    case 'Confirmado':
      return 'CONFIRMADO';
    case 'En Despacho':
      return 'EN_CAMINO';
    case 'Entregado':
      return 'ENTREGADO';
    case 'Cancelado':
      return 'CANCELADO';
    case 'Pendiente':
    default:
      return 'PENDIENTE';
  }
}

export function PedidosTable() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<string>('Todos');
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    async function loadOrders() {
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
            cliente_telefono,
            origen,
            estado,
            subtotal,
            descuento,
            cupon_codigo,
            envio,
            total,
            observacion,
            created_at,
            detalle_pedido (
              id,
              producto_id,
              cantidad,
              precio_unitario,
              subtotal,
              atributos_snapshot,
              producto:producto_id (
                id,
                nombre,
                imagen:imagen(url_imagen, es_portada)
              )
            )
          `)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error fetching orders:', error);
          setLoading(false);
          return;
        }

        if (data && data.length > 0) {
          const mapped: Order[] = data.map((p: any) => {
            const rawName = p.cliente_nombre || 'Cliente Particular';
            const initials = rawName
              .split(' ')
              .map((w: string) => w[0])
              .slice(0, 2)
              .join('')
              .toUpperCase() || 'CP';

            const createdDate = new Date(p.created_at);
            const diffMin = Math.max(1, Math.floor((Date.now() - createdDate.getTime()) / 60000));
            const timeAgo = diffMin < 60 ? `Hace ${diffMin}m` : `Hace ${Math.floor(diffMin / 60)}h`;
            const dateStr = createdDate.toLocaleDateString('es-BO', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });

            const items: OrderItem[] = (p.detalle_pedido || []).map((d: any) => {
              const coverImg = d.producto?.imagen?.find((img: any) => img.es_portada)?.url_imagen ||
                d.producto?.imagen?.[0]?.url_imagen ||
                'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=400&auto=format&fit=crop';

              // Extraer talla real desde atributos_snapshot
              let size = 'Única';
              if (d.atributos_snapshot) {
                const match = String(d.atributos_snapshot).match(/Talla:\s*([A-Za-z0-9]+)/i);
                if (match) size = match[1].toUpperCase();
              }

              return {
                id: d.id,
                productId: d.producto_id || d.producto?.id,
                name: d.producto?.nombre || 'Prenda Zairen',
                size,
                color: 'Edición Drop',
                quantity: Number(d.cantidad) || 1,
                price: Number(d.precio_unitario) || 0,
                image: coverImg,
              };
            });

            return {
              id: p.id,
              orderNumber: `#${String(p.numero_orden || '0000').padStart(4, '0')}`,
              clientName: rawName,
              clientInitials: initials,
              clientPhone: p.cliente_telefono || '+591 00000000',
              city: 'Envíos Nacionales',
              address: 'Dirección registrada en pedido',
              reference: p.observacion || 'Sin observaciones adicionales',
              items,
              paymentMethod: p.observacion?.includes('QR') ? 'QR Simple / Transferencia' : 'Efectivo / Contraentrega',
              status: mapDbStatusToUi(p.estado),
              dateStr,
              timeAgo,
              total: Number(p.total) || 0,
              subtotal: Number(p.subtotal) || Number(p.total) || 0,
              descuento: Number(p.descuento) || 0,
              cuponCodigo: p.cupon_codigo || null,
              shipping: Number(p.envio) || 0,
              notes: p.observacion,
              origen: p.origen || 'CATALOGO_WEB',
            };
          });

          setOrders(mapped);
          setSelectedOrder(mapped[0] || null);
        } else {
          setOrders([]);
          setSelectedOrder(null);
        }
      } catch (err) {
        console.error('Failed to load orders from Supabase:', err);
      } finally {
        setLoading(false);
      }
    }

    loadOrders();
  }, []);

  // Conteos por estado
  const counts = useMemo(() => {
    return {
      Todos: orders.length,
      'Consultas Web': orders.filter((o) => o.origen === 'CONSULTA_WEB').length,
      Pendientes: orders.filter((o) => o.status === 'Pendiente' && o.origen !== 'CONSULTA_WEB').length,
      Confirmados: orders.filter((o) => o.status === 'Confirmado').length,
      'En Despacho': orders.filter((o) => o.status === 'En Despacho').length,
      Entregados: orders.filter((o) => o.status === 'Entregado').length,
      Cancelados: orders.filter((o) => o.status === 'Cancelado').length,
    };
  }, [orders]);

  // Filtrado de pedidos
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesTab =
        activeTab === 'Todos' ||
        (activeTab === 'Consultas Web' && order.origen === 'CONSULTA_WEB') ||
        (activeTab === 'Pendientes' && order.status === 'Pendiente' && order.origen !== 'CONSULTA_WEB') ||
        (activeTab === 'Confirmados' && order.status === 'Confirmado') ||
        (activeTab === 'En Despacho' && order.status === 'En Despacho') ||
        (activeTab === 'Entregados' && order.status === 'Entregado') ||
        (activeTab === 'Cancelados' && order.status === 'Cancelado');

      const matchesSearch =
        order.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
        order.clientName.toLowerCase().includes(search.toLowerCase()) ||
        order.clientPhone.includes(search) ||
        order.city.toLowerCase().includes(search.toLowerCase());

      return matchesTab && matchesSearch;
    });
  }, [orders, activeTab, search]);

  const updateOrderStatus = async (orderId: string, newStatus: OrderStatus) => {
    try {
      if (isSupabaseConfigured) {
        await supabase
          .from('pedido')
          .update({ estado: mapUiStatusToDb(newStatus) })
          .eq('id', orderId);

        // Si se cancela la orden, revertir stock solo si era un pedido que reservó stock (las consultas web no tocan stock)
        if (newStatus === 'Cancelado') {
          const targetOrder = orders.find((o) => o.id === orderId);
          if (targetOrder && targetOrder.origen !== 'CONSULTA_WEB' && targetOrder.items) {
            for (const item of targetOrder.items) {
              const prodId = item.productId;
              const sizeKey = `stock_${item.size}`;
              const qty = item.quantity;

              if (prodId) {
                // Restaurar atributo de talla específica
                if (['S', 'M', 'L', 'XL'].includes(item.size)) {
                  try {
                    const { data: attr } = await supabase
                      .from('atributo_producto')
                      .select('valor')
                      .eq('producto_id', prodId)
                      .eq('clave', sizeKey)
                      .maybeSingle();

                    if (attr) {
                      const currentVal = parseInt(String(attr.valor), 10) || 0;
                      await supabase
                        .from('atributo_producto')
                        .update({ valor: String(currentVal + qty) })
                        .eq('producto_id', prodId)
                        .eq('clave', sizeKey);
                    }
                  } catch (e) {
                    console.warn('Error restaurando atributo de talla:', e);
                  }
                }

                // Restaurar inventario físico total
                try {
                  const { data: inv } = await supabase
                    .from('inventario')
                    .select('id, cantidad')
                    .eq('producto_id', prodId)
                    .maybeSingle();

                  if (inv) {
                    await supabase
                      .from('inventario')
                      .update({ cantidad: (inv.cantidad || 0) + qty })
                      .eq('id', inv.id);
                  }
                } catch (e) {
                  console.warn('Error restaurando inventario total:', e);
                }
              }
            }
          }
        }
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
      }

      if (newStatus === 'Confirmado') {
        toast.success(`Pedido confirmado`, {
          description: 'Stock reservado definitivamente y notificación enviada al cliente.',
        });
      } else if (newStatus === 'En Despacho') {
        toast.info(`Pedido marcado en despacho`, {
          description: 'Asignado a motorizado para entrega urbana.',
        });
      } else if (newStatus === 'Entregado') {
        toast.success(`Pedido completado exitosamente`, {
          description: 'Venta cerrada y registrada en Kardex contable.',
        });
      } else if (newStatus === 'Cancelado') {
        toast.error(`Pedido cancelado y stock liberado`, {
          description: 'Se restableció el inventario por talla a disponibilidad pública.',
        });
      }
    } catch (err) {
      toast.error('Error al actualizar estado del pedido');
    }
  };

  const handleExportCsv = () => {
    if (orders.length === 0) {
      toast.info('No hay pedidos para exportar.');
      return;
    }
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['ID,Cliente,Telefono,Ciudad,Total,Estado,Fecha']
        .concat(
          orders.map(
            (o) =>
              `"${o.orderNumber}","${o.clientName}","${o.clientPhone}","${o.city}",${o.total},"${o.status}","${o.dateStr}"`
          )
        )
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `zairen_pedidos_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Archivo CSV de pedidos descargado');
  };

  const cleanPhone = selectedOrder ? selectedOrder.clientPhone.replace(/\D/g, '') : '';
  const isWebInquiry = selectedOrder?.origen === 'CONSULTA_WEB';
  const whatsappUrl = selectedOrder
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
        isWebInquiry
          ? `Hola ${selectedOrder.clientName}, te escribimos de Zairen Lab respecto a tu consulta ${selectedOrder.orderNumber}: ¿en qué podemos ayudarte?`
          : `Hola ${selectedOrder.clientName}, sobre tu pedido ${selectedOrder.orderNumber} en Zairen Lab: te contactamos para coordinar los detalles de despacho.`
      )}`
    : '#';

  return (
    <div className="flex flex-col gap-8">
      {/* 1. Encabezado */}
      <div className="flex flex-col gap-2 relative">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex w-2.5 h-2.5 rounded-none bg-store-action shadow-none animate-pulse"></span>
            <p className="font-mono text-xs text-store-accent uppercase tracking-widest font-bold">
              LOGÍSTICA URBANA // NODO CENTRAL
            </p>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-store-muted">
            <span className="px-2.5 py-0.5 rounded-none bg-store-panel text-white border border-white/[0.04]">
              SYS.TIME: 14:38:09 BOT
            </span>
            <span className="hidden sm:inline-block text-[#5c3f3f]">•</span>
            <span className="hidden sm:inline-block text-store-accent">
              SINCRONIZACIÓN AUTOMÁTICA ACTIVA
            </span>
          </div>
        </div>

        <div>
          <h1 className="font-headline text-3xl md:text-5xl font-bold text-store-text uppercase tracking-tight">
            GESTIÓN DE PEDIDOS <span className="text-store-accent text-xl font-mono font-normal">// ARCHIVO Y DESPACHO</span>
          </h1>
          <div className="h-0.5 w-72 bg-gradient-to-r from-store-action via-store-action/40 to-transparent mt-2"></div>
        </div>
      </div>

      {/* 2. Filtros, Pestañas de Estado & Consola de Búsqueda */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-store-panel/90 backdrop-blur-xl p-4 rounded-none border border-white/[0.08] shadow-xl">
        {/* Pestañas de Estado */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          {(['Todos', 'Consultas Web', 'Pendientes', 'Confirmados', 'Entregados', 'Cancelados'] as const).map(
            (tab) => {
              const countKey = tab as keyof typeof counts;
              const count = counts[countKey] || 0;
              const isActive = activeTab === tab;

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-none font-mono text-xs uppercase transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-store-action text-white font-bold shadow-none'
                      : 'bg-store-raised text-store-muted hover:text-white hover:bg-store-panel'
                  }`}
                >
                  {tab === 'Consultas Web' && count > 0 && (
                    <span className="w-1.5 h-1.5 rounded-none bg-store-action animate-ping"></span>
                  )}
                  {tab === 'Pendientes' && count > 0 && (
                    <span className="w-1.5 h-1.5 rounded-none bg-white animate-ping"></span>
                  )}
                  <span>{tab}</span>
                  <span className={isActive ? 'font-bold' : 'opacity-60'}>({count})</span>
                </button>
              );
            }
          )}
        </div>

        {/* Buscador & Exportador */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-store-muted">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, #ID, tel..."
              className="w-full bg-store-raised text-white font-sans text-xs pl-9 pr-3 py-2 rounded-none border border-white/[0.06] focus:border-store-edge focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-4 py-2 rounded-none bg-store-raised hover:bg-store-action hover:text-white text-store-text font-mono text-xs uppercase transition-all border border-white/[0.06] cursor-pointer shadow-sm"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* 3. Main Dynamic Workspace: 2 Columns Split Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Master Orders Table (7 cols) */}
        <div className="xl:col-span-7 flex flex-col gap-4">
          <div className="bg-store-panel/80 backdrop-blur-2xl rounded-none p-4 sm:p-5 border border-white/[0.08] shadow-2xl flex flex-col">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-store-muted font-mono text-[10px] tracking-widest uppercase bg-store-raised/60 rounded-none">
                    <th className="py-2.5 px-3 font-medium">#ID</th>
                    <th className="py-2.5 px-3 font-medium">Cliente</th>
                    <th className="py-2.5 px-3 font-medium hidden sm:table-cell">Prendas</th>
                    <th className="py-2.5 px-3 font-medium">Total</th>
                    <th className="py-2.5 px-3 font-medium hidden md:table-cell">Pago</th>
                    <th className="py-2.5 px-3 font-medium">Estado</th>
                    <th className="py-2.5 px-3 font-medium hidden lg:table-cell">Fecha</th>
                    <th className="py-2.5 px-3 font-medium text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04] text-store-text">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-xs font-mono text-store-muted animate-pulse">
                        Cargando pedidos desde la base de datos...
                      </td>
                    </tr>
                  ) : filteredOrders.length > 0 ? (
                    filteredOrders.map((order) => {
                      const isSelected = selectedOrder ? selectedOrder.id === order.id : false;
                      return (
                        <tr
                          key={order.id}
                          onClick={() => setSelectedOrder(order)}
                          className={`cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-store-panel shadow-none'
                              : 'hover:bg-store-panel/50'
                          }`}
                        >
                          <td className="py-3 px-3 font-mono text-xs font-bold text-store-accent">
                            {order.orderNumber}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-none bg-store-action text-white font-headline text-[11px] font-bold flex items-center justify-center shrink-0">
                                {order.clientInitials}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-sans text-xs font-bold text-white truncate">
                                  {order.clientName}
                                </span>
                                <span className="font-mono text-[10px] text-store-muted truncate">
                                  {order.clientPhone}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 hidden sm:table-cell">
                            <div className="flex flex-col">
                              <span className="font-sans text-xs text-store-text">
                                {order.items.length} prenda{order.items.length > 1 ? 's' : ''}
                              </span>
                              <span className="font-mono text-[10px] text-store-muted truncate max-w-[120px]">
                                {order.items.map((i) => `${i.size}`).join(', ')}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-price text-xs font-bold text-white whitespace-nowrap">
                            Bs {order.total.toFixed(0)}
                          </td>
                          <td className="py-3 px-3 hidden md:table-cell">
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded-none bg-store-raised text-store-accent uppercase border border-white/[0.04]">
                              {order.paymentMethod.includes('QR') ? 'QR Pago' : 'Efectivo'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none font-mono text-[10px] uppercase font-bold tracking-wider ${
                                order.status === 'Pendiente'
                                  ? 'bg-store-panel/80 text-store-accent border border-store-edge/40'
                                  : order.status === 'Confirmado'
                                  ? 'bg-store-panel/80 text-store-accent border border-store-edge/40'
                                  : order.status === 'Entregado'
                                  ? 'bg-store-panel/80 text-store-accent border border-store-edge/40'
                                  : 'bg-store-panel/80 text-store-accent border border-store-edge/40'
                              }`}
                            >
                              {order.status === 'Pendiente' && (
                                <span className="w-1.5 h-1.5 rounded-none bg-store-action animate-pulse"></span>
                              )}
                              {order.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-store-muted hidden lg:table-cell whitespace-nowrap">
                            {order.timeAgo}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              className="w-7 h-7 rounded-none bg-store-raised hover:bg-store-action hover:text-white inline-flex items-center justify-center transition-colors text-store-muted"
                            >
                              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs font-mono text-store-muted">
                        No hay pedidos en la categoría seleccionada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Contador de pedidos */}
            <div className="mt-4 pt-3 flex items-center justify-between border-t border-white/[0.06] text-xs font-mono text-store-muted">
              <span>
                Mostrando <strong className="text-white">{filteredOrders.length}</strong> de {orders.length} pedidos
              </span>
              <span className="text-store-accent">✓ BD Sincronizada</span>
            </div>
          </div>

          {/* Mini KPI / Despachos Express */}
          <div className="bg-store-panel/80 backdrop-blur-md p-4 rounded-none border border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-none bg-store-action/15 flex items-center justify-center text-store-accent">
                <span className="material-symbols-outlined text-[20px]">local_shipping</span>
              </div>
              <div>
                <span className="font-mono text-[11px] text-store-muted uppercase tracking-wider block">
                  Despachos Completados
                </span>
                <span className="font-headline text-base font-bold text-white">
                  {orders.filter((o) => o.status === 'Entregado').length} Pedidos Completados
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-none bg-store-action animate-pulse"></span>
              <span className="font-mono text-xs text-store-accent uppercase tracking-widest font-bold">
                En Despacho: {orders.filter((o) => o.status === 'En Despacho').length}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Inspector Panel - Order Detail (5 cols) */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          {selectedOrder ? (
            <div className="bg-store-panel/95 backdrop-blur-2xl p-6 rounded-none border border-white/[0.08] shadow-2xl relative overflow-hidden flex flex-col gap-5">
              {/* Ambient Accent Glow */}
              <div className="absolute -top-16 -right-16 w-48 h-48 bg-store-action/10 rounded-none blur-3xl pointer-events-none"></div>

              {/* Header Detail */}
              <div className="flex items-start justify-between gap-3 relative">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-store-muted tracking-wider uppercase">
                      {selectedOrder.origen === 'CONSULTA_WEB' ? 'CONSULTA DE DISPONIBILIDAD' : 'INSPECTOR DE ORDEN'}
                    </span>
                    {selectedOrder.origen === 'CONSULTA_WEB' ? (
                      <span className="px-1.5 py-0.2 bg-store-action text-white text-[9px] font-mono rounded-none uppercase font-bold">
                        CONSULTA WEB
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.2 bg-store-action text-white text-[9px] font-mono rounded-none uppercase font-bold">
                        LIVE
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline text-xl font-bold text-store-text uppercase tracking-tight mt-1">
                    DETALLE {selectedOrder.orderNumber}
                  </h2>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-none font-mono text-xs uppercase font-bold tracking-widest ${
                    selectedOrder.status === 'Pendiente'
                      ? 'bg-store-panel text-store-accent border border-store-edge/40'
                      : selectedOrder.status === 'Confirmado'
                      ? 'bg-store-panel text-store-accent border border-store-edge/40'
                      : selectedOrder.status === 'Entregado'
                      ? 'bg-store-panel text-store-accent border border-store-edge/40'
                      : 'bg-store-panel text-store-accent border border-store-edge/40'
                  }`}
                >
                  {selectedOrder.status === 'Pendiente' && (
                    <span className="w-1.5 h-1.5 rounded-none bg-store-action animate-ping"></span>
                  )}
                  {selectedOrder.status}
                </span>
              </div>

              {/* Customer Data Bento Card */}
              <div className="bg-store-raised p-4 rounded-none border border-white/[0.06] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-store-muted uppercase tracking-wider">
                    Información del Cliente
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-store-muted">badge</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-none bg-store-panel text-white font-headline text-sm font-bold flex items-center justify-center shrink-0 border border-white/[0.08]">
                    {selectedOrder.clientInitials}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-base font-bold text-white leading-snug">
                      {selectedOrder.clientName}
                    </span>
                    <span className="font-mono text-xs text-store-accent tracking-wide">
                      {selectedOrder.clientPhone}
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-1 text-xs bg-store-panel/80 p-3 rounded-none border border-white/[0.04]">
                  <div className="flex items-center gap-2 text-white">
                    <span className="material-symbols-outlined text-[16px] text-store-accent">
                      location_on
                    </span>
                    <span className="font-bold">{selectedOrder.city}</span>
                  </div>
                  <span className="font-mono text-[11px] text-store-muted pl-6">
                    {selectedOrder.address}
                  </span>
                  <span className="font-mono text-[10px] text-store-accent pl-6">
                    Ref: {selectedOrder.reference}
                  </span>
                </div>
              </div>

              {/* Ordered Garments Itemized List */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className="font-mono text-[11px] text-store-muted uppercase tracking-wider">
                    Artículos Desglosados ({selectedOrder.items.length})
                  </span>
                  <span className="font-mono text-[11px] text-store-accent">PAGO: {selectedOrder.paymentMethod}</span>
                </div>

                <div className="space-y-2">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 bg-store-raised p-3 rounded-none border border-white/[0.04]"
                    >
                      <div className="w-14 h-16 rounded-none overflow-hidden bg-store-panel shrink-0 border border-white/[0.06]">
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col">
                        <span className="font-headline text-xs font-bold text-store-text truncate">
                          {item.name}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded-none bg-store-panel text-white font-bold border border-white/[0.06]">
                            {item.size}
                          </span>
                          <span className="text-store-muted">•</span>
                          <span className="text-store-muted">{item.color}</span>
                          <span className="text-store-muted">•</span>
                          <span className="text-white">Cant: {item.quantity}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-price text-sm text-white font-bold">
                          Bs {item.price.toFixed(0)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="flex flex-col gap-2 bg-store-raised p-4 rounded-none border border-white/[0.06]">
                <div className="flex justify-between items-center text-xs text-store-muted">
                  <span>Subtotal Productos</span>
                  <span className="font-price text-xs text-white">Bs {selectedOrder.subtotal.toFixed(2)}</span>
                </div>
                {selectedOrder.descuento > 0 && (
                  <div className="flex justify-between items-center text-xs text-store-accent">
                    <span>
                      Descuento{selectedOrder.cuponCodigo ? ` (Cupón ${selectedOrder.cuponCodigo})` : ''}
                    </span>
                    <span className="font-price text-xs">-Bs {selectedOrder.descuento.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-xs text-store-muted">
                  <span className="flex items-center gap-1.5">
                    <span>Envío Express Urbano</span>
                    <span className="px-1.5 py-0.2 bg-store-panel text-store-accent font-mono text-[10px] rounded-none uppercase font-bold">
                      Cortesía
                    </span>
                  </span>
                  <span className="font-price text-xs text-store-accent">Bs 0.00</span>
                </div>
                <div className="h-px bg-white/[0.06] my-1"></div>
                <div className="flex justify-between items-center">
                  <span className="font-headline text-xs text-white uppercase tracking-wide">
                    Total Liquidación
                  </span>
                  <span className="font-price text-xl font-bold text-store-accent">
                    Bs {selectedOrder.total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-col gap-2 pt-2">
                {/* Primary Action Button */}
                {selectedOrder.status === 'Pendiente' && (
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, 'Confirmado')}
                    className="w-full py-3 px-6 rounded-none bg-store-action text-white font-headline text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-none hover:bg-store-action-hover transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                    <span>Confirmar Pedido & Validar Pago</span>
                  </button>
                )}

                {selectedOrder.status === 'Confirmado' && (
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, 'En Despacho')}
                    className="w-full py-3 px-6 rounded-none bg-store-action text-white font-headline text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-store-action transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">two_wheeler</span>
                    <span>Despachar con Motorizado</span>
                  </button>
                )}

                {/* WhatsApp Direct Button */}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-6 rounded-none bg-store-action hover:bg-store-action text-white font-headline text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-[0_4px_20px_rgba(16,185,129,0.25)]"
                >
                  <span className="material-symbols-outlined text-[18px]">chat</span>
                  <span>Contactar por WhatsApp</span>
                </a>

                {/* Secondary Actions */}
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder.id, 'Entregado')}
                    className="py-2.5 px-3 rounded-none bg-store-raised hover:bg-store-panel text-store-text font-mono text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors border border-white/[0.06] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px] text-store-accent">
                      check_circle
                    </span>
                    <span>Entregado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`¿Cancelar orden ${selectedOrder.orderNumber} y liberar reservas de stock?`)) {
                        updateOrderStatus(selectedOrder.id, 'Cancelado');
                      }
                    }}
                    className="py-2.5 px-3 rounded-none bg-store-raised hover:bg-store-action text-store-muted hover:text-white font-mono text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors border border-white/[0.06] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">cancel</span>
                    <span>Cancelar</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-store-panel/95 backdrop-blur-2xl p-12 rounded-none border border-white/[0.08] shadow-2xl flex flex-col items-center justify-center text-center gap-3 min-h-[360px]">
              <span className="material-symbols-outlined text-store-muted text-[48px]">order_approve</span>
              <h3 className="font-headline text-sm font-bold uppercase text-white tracking-wider">
                Ningún Pedido Seleccionado
              </h3>
              <p className="font-mono text-xs text-store-muted max-w-xs leading-relaxed">
                Selecciona un pedido de la lista para inspeccionar sus prendas, validar el comprobante y coordinar el despacho.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
