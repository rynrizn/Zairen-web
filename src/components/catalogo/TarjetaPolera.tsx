import { catalogImageSurface } from '../../lib/catalogPilot';
import React, { useState, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { toast } from 'sonner';
import { MorphIcon } from '../ui/MorphIcon';
import { addItem } from '../../stores/cartStore';
import { $favorites, toggleFavorite } from '../../stores/favoritesStore';
import { Heart, MessageCircle, AtSign } from 'lucide-react';
import { getOptimizedImageUrl, getResponsiveSrcSet } from '../../lib/cloudinary';
import { formatCurrency } from '../../config/site';
import { generateWhatsAppProductUrl } from '../../utils/whatsapp';
import {
  getFirstActiveChannel,
  buildChannelActionUrl,
  DEFAULT_CONTACT_CHANNELS,
  type ContactChannel,
} from '../../lib/contactChannels';

export interface TarjetaPoleraProps {
  id: string;
  slug?: string;
  nombre: string;
  precio: number;
  coleccion: string;
  coleccionSlug?: string;
  idColeccion?: string;
  descripcion?: string;
  subtitulo?: string;
  imagen: string;
  imagenDorsal?: string;
  imagenes?: string[];
  tallas?: string[];
  stockDisponible?: number;
  stockPorTalla?: Record<string, number>;
  esPrioritario?: boolean;
  priority?: boolean;
  estadoComercial?: 'preventa' | 'promocion' | 'oferta' | 'nuevo' | 'ninguno' | 'disponible' | 'agotado';
  onSelectProduct?: (product: TarjetaPoleraProps, targetElement?: HTMLElement) => void;
}

export function TarjetaPolera({
  id,
  slug,
  nombre,
  precio,
  coleccion,
  coleccionSlug,
  idColeccion,
  descripcion,
  subtitulo = 'Algodón Peinado 280 GSM • Caída Geométrica',
  imagen,
  imagenDorsal,
  imagenes,
  tallas = ['S', 'M', 'L', 'XL'],
  stockDisponible = 10,
  stockPorTalla,
  esPrioritario = false,
  priority = false,
  estadoComercial = 'ninguno',
  onSelectProduct,
}: TarjetaPoleraProps) {
  // Determinar stock de cada talla
  const getStockForTalla = (t: string) => {
    if (stockPorTalla && Object.keys(stockPorTalla).length > 0) {
      return stockPorTalla[t] ?? 0;
    }
    // Si no hay desglose pero hay tallas y stock disponible total
    if (tallas.length === 1) return stockDisponible;
    return stockDisponible > 0 ? 1 : 0;
  };

  const totalStockAvailable = stockPorTalla && Object.keys(stockPorTalla).length > 0
    ? Object.values(stockPorTalla).reduce((a, b) => a + b, 0)
    : stockDisponible;
  const isSoldOut = totalStockAvailable <= 0 || estadoComercial === 'agotado';

  // Consolidar todas las imágenes disponibles de la prenda
  const candidateImages = [
    ...(Array.isArray(imagenes) ? imagenes : []),
    imagen,
    imagenDorsal,
  ].filter((img): img is string => typeof img === 'string' && img.trim().length > 0);
  const realImages = candidateImages.filter((img) => !img.includes('zairen_logo_oficial_nehjev'));
  const allImages = realImages.length > 0
    ? Array.from(new Set(realImages))
    : (candidateImages.length > 0 ? Array.from(new Set(candidateImages)) : [imagen]);

  const [activeImgIndex, setActiveImgIndex] = useState<number>(0);
  const activeImage = allImages[Math.min(activeImgIndex, allImages.length - 1)] || allImages[0];

  // Seleccionar por defecto la primera talla con stock disponible
  const firstAvailableTalla = tallas.find((t) => getStockForTalla(t) > 0) || tallas[0] || 'M';
  const [selectedTalla, setSelectedTalla] = useState<string>(firstAvailableTalla);
  const [isAdded, setIsAdded] = useState<boolean>(false);
  const [priorityChannel, setPriorityChannel] = useState<ContactChannel | null>(null);

  const [mounted, setMounted] = useState<boolean>(false);
  const favorites = useStore($favorites);
  const isFav = mounted && (favorites.includes(id) || (!!slug && favorites.includes(slug)));

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const syncChannel = () => {
      try {
        const raw = localStorage.getItem('zairen_contact_channels');
        const list = raw ? JSON.parse(raw) : DEFAULT_CONTACT_CHANNELS;
        setPriorityChannel(getFirstActiveChannel(list));
      } catch {
        setPriorityChannel(getFirstActiveChannel(DEFAULT_CONTACT_CHANNELS));
      }
    };
    syncChannel();
    window.addEventListener('zairen-config-updated', syncChannel);
    return () => window.removeEventListener('zairen-config-updated', syncChannel);
  }, []);

  useEffect(() => {
    const available = tallas.find((t) => getStockForTalla(t) > 0);
    if (available && getStockForTalla(selectedTalla) <= 0) {
      setSelectedTalla(available);
    }
  }, [tallas, stockPorTalla, stockDisponible]);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const stockForSelected = getStockForTalla(selectedTalla);
    if (isSoldOut || stockForSelected <= 0) {
      toast.error(`La talla ${selectedTalla} está agotada`);
      return;
    }

    addItem({
      id,
      nombre,
      precio,
      talla: selectedTalla,
      imagen,
      sku: slug?.toUpperCase() || id.toUpperCase(),
      stockDisponible: stockForSelected,
    });

    setIsAdded(true);
    toast.success(`${nombre} (${selectedTalla}) añadido a la bolsa`, {
      description: `Bs. ${precio.toFixed(2)}`,
    });

    setTimeout(() => {
      setIsAdded(false);
    }, 1500);
  };

  const PlusIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const CheckIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const handleCardClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) {
      return;
    }
    if (onSelectProduct) {
      e.preventDefault();
      onSelectProduct(
        {
          id,
          slug,
          nombre,
          precio,
          coleccion,
          coleccionSlug,
          idColeccion,
          subtitulo,
          descripcion,
          imagen: allImages[0] || imagen,
          imagenDorsal: allImages[1] || imagenDorsal,
          imagenes: allImages,
          tallas,
          stockDisponible,
          stockPorTalla,
          esPrioritario,
          priority,
          estadoComercial,
        },
        e.currentTarget
      );
    }
  };

  const productUrl = `/producto/${slug || id}`;
  const selectedTallaStock = getStockForTalla(selectedTalla);

  return (
    <article
      className={`group relative flex flex-col bg-store-raised border transition-all duration-300 ease-out p-3 shadow-lg hover:-translate-y-1.5 overflow-hidden ${
        isSoldOut
          ? 'border-red-950/40 opacity-70 grayscale-[25%]'
          : 'border-store-border hover:border-store-edge/60 hover:shadow-[0_16px_36px_rgba(184,149,79,0.20)]'
      }`}
    >
      {/* Micro-línea de acento carmesí Zen en la base al hacer hover */}
      <div className="absolute bottom-0 left-0 h-[2.5px] w-0 bg-gradient-to-r from-store-action via-store-action-hover to-store-action group-hover:w-full transition-all duration-500 ease-out pointer-events-none z-20" />

      {/* Contenedor Fotográfico Orthogonal 4:5 con ajuste neutral para no recortar mangas */}
      <div className="relative w-full aspect-[4/5] bg-store-surface overflow-hidden group/img" data-product-surface={catalogImageSurface(activeImage)}>
        <a
          href={productUrl}
          onClick={handleCardClick}
          data-astro-prefetch="hover"
          className="w-full h-full flex items-center justify-center p-2.5"
        >
          {/* Imagen Activa con object-contain para no recortar mangas ni laterales */}
          <img
            key={activeImgIndex}
            src={getOptimizedImageUrl(activeImage, 600, 750)}
            srcSet={getResponsiveSrcSet(activeImage)}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            alt={`${nombre} - Imagen ${activeImgIndex + 1}`}
            width={400}
            height={500}
            loading={priority ? 'eager' : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
            {...(priority ? { fetchPriority: 'high' } : {})}
            style={{ viewTransitionName: `prod-img-${id}` }}
            className="w-full h-full object-contain filter contrast-[1.03] transition-transform duration-500 ease-out group-hover/img:scale-105"
          />
        </a>

        {/* Controles de cambio de imagen directa en la tarjeta (si hay más de 1 imagen) */}
        {allImages.length > 1 && (
          <>
            {/* Flecha Izquierda */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIndex((prev) => (prev - 1 + allImages.length) % allImages.length);
              }}
              aria-label="Ver imagen anterior"
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 bg-black/75 hover:bg-store-action text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 z-20 cursor-pointer rounded-none border border-white/10"
            >
              <span className="text-xs">‹</span>
            </button>

            {/* Flecha Derecha */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIndex((prev) => (prev + 1) % allImages.length);
              }}
              aria-label="Ver imagen siguiente"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 bg-black/75 hover:bg-store-action text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 z-20 cursor-pointer rounded-none border border-white/10"
            >
              <span className="text-xs">›</span>
            </button>

            {/* Indicadores de mini-puntos en la base de la foto */}
            <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 z-20 pointer-events-auto">
              {allImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveImgIndex(idx);
                  }}
                  aria-label={`Ver foto ${idx + 1}`}
                  className={`h-1 transition-all cursor-pointer rounded-none ${
                    activeImgIndex === idx
                      ? 'w-4 bg-store-action'
                      : 'w-1.5 bg-white/40 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {/* Badges de Disponibilidad y Estado Comercial (Cuadrados / Ortogonales) */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5 z-10 max-w-[90%]">
          {isSoldOut ? (
            <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-[#7f1d1d]/90 text-[#f87171] border border-[#dc2626]/40 backdrop-blur-sm">
              SOLD OUT
            </span>
          ) : (
            <>
              {estadoComercial === 'preventa' && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-[#6d28d9]/90 text-[#ddd6fe] border border-[#8b5cf6]/40 backdrop-blur-sm shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                  PRE-ORDER
                </span>
              )}
              {estadoComercial === 'promocion' && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-store-action text-store-ink border border-store-edge">
                  PROMO
                </span>
              )}
              {estadoComercial === 'oferta' && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-[#b91c1c]/90 text-[#fecaca] border border-[#ef4444]/40 backdrop-blur-sm shadow-[0_0_8px_rgba(239,68,68,0.4)]">
                  OFERTA
                </span>
              )}
              {estadoComercial === 'nuevo' && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-store-raised text-store-accent border border-store-edge/60">
                  NUEVO
                </span>
              )}
              {(estadoComercial === 'ninguno' || estadoComercial === 'disponible') && (
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-bold bg-store-raised/90 text-store-text border border-white/20 backdrop-blur-sm">
                  DISPONIBLE
                </span>
              )}
            </>
          )}
        </div>

        {/* Botón de Favorito Ortogonal Zen */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFavorite(id, slug, nombre);
          }}
          aria-label={isFav ? `Quitar ${nombre} de favoritos` : `Guardar ${nombre} en favoritos`}
          title={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
          className={`absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-none border flex items-center justify-center transition-all cursor-pointer backdrop-blur-sm ${
            isFav
              ? 'bg-store-action border-store-edge text-store-ink shadow-[0_0_12px_rgba(184,149,79,0.6)]'
              : 'bg-store-raised/80 hover:bg-store-raised text-store-muted hover:text-white border-white/20 hover:border-store-edge'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-current text-store-text' : ''}`} />
        </button>
      </div>

      {/* Ficha Inferior con Información de Prenda */}
      <div className="flex flex-col flex-1 justify-between gap-3 pt-3 px-1">
        <div>
          <span className="text-[10px] font-mono text-store-accent uppercase tracking-widest block font-bold">
            {coleccion}
          </span>
          <a href={productUrl} onClick={handleCardClick} className="block mt-0.5">
            <h3 className="font-display text-sm md:text-base font-bold text-store-text uppercase tracking-tight line-clamp-1 group-hover:text-store-accent transition-colors">
              {nombre}
            </h3>
          </a>
          <p className="text-xs font-body text-store-muted line-clamp-1 mt-0.5">
            {subtitulo}
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-2.5 border-t border-store-border">
          {/* Selector de Tallas Cuadrado / Ortogonal */}
          <div className="flex items-center gap-1.5">
            {tallas.map((talla) => {
              const isSelected = selectedTalla === talla;
              const stockThisTalla = getStockForTalla(talla);
              const isTallaAgotada = isSoldOut || stockThisTalla <= 0;
              return (
                <button
                  key={talla}
                  type="button"
                  onClick={() => !isTallaAgotada && setSelectedTalla(talla)}
                  disabled={isTallaAgotada}
                  title={isTallaAgotada ? `Talla ${talla} agotada` : `Talla ${talla}`}
                  className={`w-7 h-7 text-xs font-mono font-bold flex items-center justify-center transition-all border ${
                    isTallaAgotada
                      ? 'bg-store-raised/50 text-store-muted/40 border-white/[0.04] line-through cursor-not-allowed opacity-30 pointer-events-none'
                      : isSelected
                      ? 'bg-store-action text-store-ink border-store-edge shadow-[0_0_10px_rgba(184,149,79,0.5)] cursor-pointer active:scale-90'
                      : 'bg-store-panel text-store-accent hover:bg-store-panel hover:text-white border-white/[0.08] cursor-pointer active:scale-90'
                  }`}
                >
                  {talla}
                </button>
              );
            })}
          </div>

          {/* Precio y Botón Agregar Carrito Cuadrado / Ortogonal */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex flex-col">
              <span className="text-[9px] font-mono text-store-muted uppercase tracking-wider">
                PRECIO
              </span>
              <span className="font-mono text-base md:text-lg font-bold text-store-text tracking-tight">
                {formatCurrency(precio)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">{priorityChannel && (
              <a
                href={
                  priorityChannel.type === 'whatsapp'
                    ? generateWhatsAppProductUrl({
                        nombre,
                        talla: selectedTalla,
                        url: typeof window !== 'undefined' ? `${window.location.origin}${productUrl}` : productUrl,
                      })
                    : buildChannelActionUrl(priorityChannel, {
                        nombre,
                        precio,
                        moneda: 'Bs',
                        url: typeof window !== 'undefined' ? `${window.location.origin}${productUrl}` : productUrl,
                      })
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title={`Consultar por ${priorityChannel.name}`}
                aria-label={`Consultar ${nombre} por ${priorityChannel.name}`}
                className="w-9 h-9 shrink-0 flex items-center justify-center font-bold transition-all border bg-store-raised hover:bg-store-panel text-store-muted hover:text-store-accent border-store-border hover:border-store-edge cursor-pointer active:scale-95 mr-1.5 rounded-none"
              >
                {priorityChannel.type === 'whatsapp' ? (
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AtSign className="w-4 h-4 text-store-muted" />
                )}
              </a>
            )}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isSoldOut}
              aria-label={`Añadir ${nombre} al carrito`}
              title="Añadir a la bolsa"
              className={`w-9 h-9 shrink-0 flex items-center justify-center font-bold transition-all cursor-pointer border active:scale-95 ${
                isSoldOut
                  ? 'bg-store-panel text-[#5c3f3f] border-store-border cursor-not-allowed'
                  : isAdded
                  ? 'bg-[#047857] text-store-text border-[#10b981]'
                  : 'bg-store-action hover:bg-store-action text-store-ink hover:text-store-ink border-[#FAF9F6] hover:border-store-edge'
              }`}
            >
              <MorphIcon
                state={isAdded ? 'B' : 'A'}
                IconA={PlusIcon}
                IconB={CheckIcon}
                className="w-5 h-5"
              />
            </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
