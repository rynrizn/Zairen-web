import { GarmentImage } from './GarmentImage';
import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '@nanostores/react';
import {
  $cart,
  $isDrawerOpen,
  closeDrawer,
  removeItem,
  updateQuantity,
  clearCart,
  getCartSubtotal,
  validarYLimpiarCarrito,
} from '../../stores/cartStore';
import { formatCurrency } from '../../config/site';
import { calcularDescuentoCupon, normalizarCodigoCupon } from '../../lib/cupones';
import { generateWhatsAppInquiryUrl } from '../../utils/whatsapp';
import { TurnstileWidget } from '../common/TurnstileWidget';
import { toast } from '@/lib/toast';
import { ShoppingBag, X, Plus, Minus, ArrowRight, Truck, Ticket, Check } from 'lucide-react';

export function CarritoDrawer() {
  const cart = useStore($cart);
  const isOpen = useStore($isDrawerOpen);
  const [requiresDelivery, setRequiresDelivery] = useState<boolean>(false);
  const [clientNotes, setClientNotes] = useState<string>('');
  const [hasCoupon, setHasCoupon] = useState<boolean>(false);
  const [couponInput, setCouponInput] = useState<string>('');
  const [couponLoading, setCouponLoading] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    codigo: string;
    porcentaje: number;
    fechaExpiracion?: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [honeypotValue, setHoneypotValue] = useState<string>('');
  const [, setCurrencyTick] = useState<number>(0);
  const lastInquiryAttemptRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleCurrencyChange = () => {
        setCurrencyTick((t) => t + 1);
      };

      const handleTurnstileVerified = (e: any) => {
        const token = e.detail?.token || 'verified';
        setTurnstileToken(token);
      };

      window.addEventListener('zairen-currency-changed', handleCurrencyChange);
      document.addEventListener('turnstile:verified', handleTurnstileVerified);
      return () => {
        window.removeEventListener('zairen-currency-changed', handleCurrencyChange);
        document.removeEventListener('turnstile:verified', handleTurnstileVerified);
      };
    }
  }, []);

  // Validar y depurar items de la lista al abrir el drawer o al montar
  useEffect(() => {
    if (isOpen && cart.length > 0) {
      validarYLimpiarCarrito();
    }
  }, [isOpen]);

  useEffect(() => {
    if (cart.length > 0) {
      validarYLimpiarCarrito();
    }
  }, []);

  const subtotal = getCartSubtotal(cart);
  const couponCalc = appliedCoupon
    ? calcularDescuentoCupon(subtotal, appliedCoupon.porcentaje)
    : { subtotal, porcentaje: 0, totalFinal: subtotal, descuento: 0 };
  const total = couponCalc.totalFinal;

  useEffect(() => {
    if (cart.length === 0 && (appliedCoupon || hasCoupon || couponInput)) {
      setHasCoupon(false);
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponError(null);
    }
  }, [cart.length]);

  const handleToggleCouponCheck = (checked: boolean) => {
    setHasCoupon(checked);
    if (!checked) {
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponError(null);
    }
  };

  const handleApplyCoupon = async () => {
    if (!hasCoupon || couponLoading) return;
    const code = normalizarCodigoCupon(couponInput);
    if (code.length < 3) {
      setCouponError('Ingresa un código válido.');
      return;
    }

    setCouponLoading(true);
    setCouponError(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    try {
      const res = await fetch('/api/cupones/validar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ codigo: code }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.valid) {
        const msg =
          res.status === 504 || data?.error === 'TIMEOUT'
            ? 'Intentar de nuevo'
            : data.message || 'El código de cupón no es válido.';
        setCouponError(msg);
        setAppliedCoupon(null);
        toast.error(msg);
        return;
      }

      setAppliedCoupon({
        codigo: data.codigo,
        porcentaje: Number(data.porcentaje_descuento),
        fechaExpiracion: data.fecha_expiracion,
      });
      setCouponInput(data.codigo);
      setCouponError(null);
      toast.success(`Cupón ${data.codigo} aplicado (-${data.porcentaje_descuento}%).`);
    } catch (err: any) {
      const msg =
        err?.name === 'AbortError'
          ? 'Intentar de nuevo'
          : 'No se pudo verificar el cupón. Intenta nuevamente.';
      setCouponError(msg);
      toast.error(msg);
    } finally {
      clearTimeout(timeoutId);
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError(null);
  };

  const handleCheckoutWhatsApp = async () => {
    if (cart.length === 0 || isSubmitting) return;

    // 1. Detección de Bot mediante Honeypot
    if (honeypotValue.trim() !== '') {
      toast.error('Detección de bot: Envío bloqueado.');
      return;
    }

    // 2. Control de doble clic / frecuencia (mínimo 4s entre envíos)
    const now = Date.now();
    if (now - lastInquiryAttemptRef.current < 4000) {
      toast.warning('Por favor espera un momento antes de volver a enviar.');
      return;
    }
    lastInquiryAttemptRef.current = now;

    const combinedNotes = requiresDelivery
      ? `[Requiere Envío a Domicilio] ${clientNotes}`.trim()
      : clientNotes.trim();

    // 3. Generar enlace de WhatsApp de forma inmediata
    const whatsappUrl = generateWhatsAppInquiryUrl(
      cart,
      combinedNotes,
      requiresDelivery,
      appliedCoupon
        ? {
            codigo: appliedCoupon.codigo,
            porcentaje: appliedCoupon.porcentaje,
            descuento: couponCalc.descuento,
            totalFinal: couponCalc.totalFinal,
          }
        : undefined
    );

    // 4. Apertura SÍNCRONA de WhatsApp para evitar bloqueo de ventanas emergentes
    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile) {
      window.location.href = whatsappUrl;
    } else if (typeof window !== 'undefined') {
      window.open(whatsappUrl, '_blank');
    }

    // 5. Envío en segundo plano al servidor para registrar la consulta en el panel
    setIsSubmitting(true);
    const toastLoading = toast.loading('Registrando tu consulta...');

    try {
      const response = await fetch('/api/checkout-validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          items: cart,
          subtotal,
          shipping: 0,
          total,
          notes: combinedNotes,
          couponCode: appliedCoupon?.codigo || undefined,
          turnstileToken: turnstileToken || 'bypass_dev',
        }),
      });

      const data = await response.json().catch(() => ({}));

      toast.dismiss(toastLoading);

      if (response.ok && data.success) {
        clearCart();
        closeDrawer();
        setClientNotes('');
        setHasCoupon(false);
        setCouponInput('');
        setAppliedCoupon(null);
        setCouponError(null);
        toast.success('Consulta registrada con éxito. Puedes continuar tu atención por WhatsApp.');
      } else if (response.status === 409 && data?.error) {
        setAppliedCoupon(null);
        setCouponError(data.message || 'El cupón ya no está disponible.');
        toast.error(data.message || 'El cupón aplicado ya fue utilizado o expiró.');
      } else {
        // La consulta por WhatsApp ya se abrió; avisar al usuario de forma no bloqueante
        toast.info('Se abrió WhatsApp con tu mensaje. Puedes continuar tu consulta directamente por el chat.');
      }
    } catch {
      toast.dismiss(toastLoading);
      toast.info('Se abrió WhatsApp con tu mensaje. Puedes continuar tu consulta directamente por el chat.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Bloquear scroll de la página cuando el Drawer esté abierto
  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isOpen) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = 'unset';
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lista de Consulta"
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop con desenfoque zen minimalista */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-300"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      {/* Panel Lateral Orthogonal */}
      <div className="relative w-full max-w-md bg-store-surface border-l border-store-border flex flex-col h-full shadow-2xl z-10 transition-transform duration-300 ease-out animate-in slide-in-from-right duration-300">
        {/* Cabecera del Drawer */}
        <div className="flex items-center justify-between p-4 border-b border-store-border bg-store-raised">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-none bg-store-action" />
            <h2 className="font-display text-base font-bold uppercase tracking-tight text-store-text">
              Lista de Consulta
            </h2>
            <span className="text-xs font-mono text-store-muted">
              ({cart.reduce((sum, item) => sum + item.cantidad, 0)})
            </span>
          </div>

          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Cerrar lista"
            className="w-8 h-8 rounded-none flex items-center justify-center text-store-muted hover:text-store-text hover:bg-white/5 transition-colors cursor-pointer border border-transparent hover:border-store-border"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lista de Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 border border-dashed border-store-border flex items-center justify-center text-store-muted">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <div>
                <p className="font-display text-sm font-bold uppercase text-store-text tracking-tight">
                  Tu lista está vacía
                </p>
                <p className="text-xs font-body text-store-muted mt-1">
                  Agrega prendas del catálogo para consultar disponibilidad por WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="mt-2 px-4 py-2 text-xs font-mono uppercase tracking-wider font-bold text-store-ink bg-store-action hover:bg-store-action hover:text-store-ink transition-colors cursor-pointer rounded-none"
              >
                Ver Catálogo
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.id}-${item.talla}`}
                className="flex gap-3 p-3 bg-store-raised border border-store-border relative group"
              >
                {/* Imagen Cuadrada Orthogonal */}
                <GarmentImage name={item.nombre}
                  src={item.imagen}
                  alt={item.nombre}
                  className="w-20 h-20 object-contain bg-store-surface border border-store-border shrink-0"
                />

                {/* Detalles de la prenda */}
                <div className="flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-xs md:text-sm font-bold text-store-text uppercase tracking-tight truncate">
                        {item.nombre}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id, item.talla)}
                        className="text-store-muted hover:text-store-accent p-1 cursor-pointer"
                        title="Eliminar de la lista"
                        aria-label="Eliminar"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-store-panel text-store-text font-bold rounded-none">
                        TALLA: {item.talla}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-store-border/60">
                    {/* Control de Cantidad Ortogonal (sin tope artificial de stock) */}
                    <div className="flex items-center border border-store-border bg-store-surface">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.talla, item.cantidad - 1)}
                        className="w-6 h-6 flex items-center justify-center text-xs text-store-muted hover:text-white cursor-pointer active:scale-90 transition-transform rounded-none"
                        title="Disminuir cantidad"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs font-mono font-bold text-store-text">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.talla, item.cantidad + 1)}
                        disabled={item.cantidad >= 99}
                        title="Aumentar cantidad"
                        className={`w-6 h-6 flex items-center justify-center text-xs rounded-none ${
                          item.cantidad >= 99
                            ? 'text-white/20 cursor-not-allowed'
                            : 'text-store-muted hover:text-white cursor-pointer active:scale-90 transition-transform'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Precio Estimado */}
                    <div className="text-right">
                      <span className="font-mono text-xs md:text-sm font-bold text-store-text">
                        {formatCurrency(item.precio * item.cantidad)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pie de Consulta y Checkout */}
        {cart.length > 0 && (
          <div className="p-4 bg-store-raised border-t border-store-border space-y-3 max-h-[62vh] overflow-y-auto">
            {/* Opción de Envío a Domicilio */}
            <div className="bg-store-surface p-3 border border-store-border">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={requiresDelivery}
                  onChange={(e) => setRequiresDelivery(e.target.checked)}
                  className="w-4 h-4 rounded-none bg-store-raised border border-store-border text-store-accent focus-visible:outline-2 focus-visible:outline-store-accent accent-store-action cursor-pointer"
                />
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-store-text">
                  <Truck className="w-3.5 h-3.5 text-store-accent" />
                  <span>¿Deseas coordinar envío a domicilio?</span>
                </div>
              </label>

              {/* Si marca envío, se despliega el cuadro de referencia */}
              {requiresDelivery ? (
                <div className="mt-2.5 pt-2 border-t border-white/[0.06] animate-in fade-in duration-200">
                  <p className="text-[10px] font-mono text-store-muted mb-1.5">
                    * El costo de entrega se coordinará directamente al confirmar disponibilidad.
                  </p>
                  <label htmlFor="inquiry-notes" className="block text-[10px] font-mono text-store-text uppercase tracking-wider mb-1">
                    Dirección o Zona de Entrega:
                  </label>
                  <textarea
                    id="inquiry-notes"
                    value={clientNotes}
                    onChange={(e) => setClientNotes(e.target.value)}
                    placeholder="Ej: Zona Central, Calle Sucre..."
                    rows={2}
                    maxLength={200}
                    className="w-full bg-store-raised border border-store-border text-xs font-body text-store-text p-2 focus:border-store-edge focus:outline-none resize-none rounded-none"
                  />
                </div>
              ) : (
                <p className="text-[10px] font-mono text-store-muted mt-1 pl-6">
                  Recojo directo sin costo de envío.
                </p>
              )}
            </div>

            {/* Cupón de Descuento (campo activado únicamente al marcar el check) */}
            <div className="bg-store-surface p-3 border border-store-border">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hasCoupon}
                  onChange={(e) => handleToggleCouponCheck(e.target.checked)}
                  className="w-4 h-4 rounded-none bg-store-raised border border-store-border text-store-accent focus-visible:outline-2 focus-visible:outline-store-accent accent-store-action cursor-pointer"
                />
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-store-text">
                  <Ticket className="w-3.5 h-3.5 text-store-accent" />
                  <span>¿Tienes un cupón de descuento?</span>
                </div>
              </label>

              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    if (couponError) setCouponError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyCoupon();
                    }
                  }}
                  disabled={!hasCoupon || couponLoading || Boolean(appliedCoupon)}
                  placeholder={hasCoupon ? 'Ej: ZRNXX-XXXX' : 'Marca el check para activar'}
                  maxLength={40}
                  aria-label="Código de cupón"
                  className={`flex-1 px-2.5 py-2 text-xs font-mono uppercase rounded-none border focus:outline-none transition-colors ${
                    !hasCoupon
                      ? 'bg-store-raised/50 border-store-border/60 text-store-muted cursor-not-allowed opacity-60'
                      : appliedCoupon
                      ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-300 cursor-default'
                      : 'bg-store-raised border-store-border text-store-text focus:border-store-edge'
                  }`}
                />
                {appliedCoupon ? (
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="px-3 py-2 text-[11px] font-mono font-bold uppercase rounded-none bg-store-panel hover:bg-store-action text-store-text hover:text-store-ink border border-store-border transition-colors cursor-pointer"
                  >
                    Quitar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={!hasCoupon || couponLoading || couponInput.trim().length < 3}
                    className={`px-3 py-2 text-[11px] font-mono font-bold uppercase rounded-none border transition-colors ${
                      !hasCoupon || couponLoading || couponInput.trim().length < 3
                        ? 'bg-store-panel text-store-muted border-store-border cursor-not-allowed opacity-60'
                        : 'bg-store-action hover:bg-store-action-hover text-store-ink border-store-edge cursor-pointer'
                    }`}
                  >
                    {couponLoading ? 'Validando...' : 'Aplicar'}
                  </button>
                )}
              </div>

              {appliedCoupon && (
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-emerald-400">
                  <span className="flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    Cupón <strong>{appliedCoupon.codigo}</strong> (-{appliedCoupon.porcentaje}%)
                  </span>
                  <span>
                    Válido hasta{' '}
                    {appliedCoupon.fechaExpiracion
                      ? new Date(appliedCoupon.fechaExpiracion).toLocaleDateString('es-BO')
                      : '31/12/2026'}
                  </span>
                </div>
              )}

              {couponError && (
                <p className="mt-1.5 text-[11px] font-mono text-store-accent">
                  {couponError}
                </p>
              )}
            </div>

            {/* Desglose Económico */}
            <div className="space-y-1.5 pt-2 border-t border-store-border text-xs font-mono">
              <div className="flex justify-between text-store-muted">
                <span>Prendas ({cart.reduce((sum, item) => sum + item.cantidad, 0)})</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {appliedCoupon && couponCalc.descuento > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>
                    Cupón {appliedCoupon.codigo} (-{appliedCoupon.porcentaje}%)
                  </span>
                  <span>-{formatCurrency(couponCalc.descuento)}</span>
                </div>
              )}
              {requiresDelivery && (
                <div className="flex justify-between text-store-muted">
                  <span>Envío</span>
                  <span className="text-store-text">A coordinar precio</span>
                </div>
              )}
              <div className="flex justify-between text-store-text font-bold text-sm pt-1 border-t border-store-border">
                <span>TOTAL ESTIMADO</span>
                <span className="text-store-accent">{formatCurrency(total)}</span>
              </div>
            </div>

            {/* Cloudflare Turnstile */}
            <div className="pt-1">
              <TurnstileWidget onVerify={(t) => setTurnstileToken(t)} action="inquiry_cart" />
            </div>

            {/* Honeypot Anti-Bot (Oculto) */}
            <input
              id="cart-honeypot"
              type="text"
              name="company_tax_id_ref"
              value={honeypotValue}
              onChange={(e) => setHoneypotValue(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              aria-label="No completar"
              className="absolute opacity-0 pointer-events-none -left-[9999px]"
            />

            {/* Botón de Envío de Consulta hacia WhatsApp */}
            <button
              type="button"
              onClick={handleCheckoutWhatsApp}
              disabled={isSubmitting}
              className={`w-full py-3.5 px-4 font-mono text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 shadow-lg rounded-none ${
                isSubmitting
                  ? 'bg-store-panel text-store-muted cursor-not-allowed border border-store-border'
                  : 'bg-store-action hover:bg-store-action-hover text-store-ink border border-store-edge cursor-pointer'
              }`}
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-none animate-spin" />
                  <span>Procesando consulta...</span>
                </>
              ) : (
                <>
                  <span>Enviar Consulta por WhatsApp</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between text-[10px] font-mono text-store-muted">
              <button
                type="button"
                onClick={clearCart}
                className="hover:text-store-accent transition-colors underline cursor-pointer"
              >
                Vaciar lista
              </button>
              <span>Atención 1 a 1 sin intermediarios</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
