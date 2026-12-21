import '../../styles/garment-card.css';
import { GarmentImage } from './GarmentImage';
import { OptionPicker } from '../ui/OptionPicker';
import React, { useState, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { toast } from '@/lib/toast';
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

  return (
    <article className="garment-card">
      <div className="garment-photo">
        <a
          href={productUrl}
          onClick={handleCardClick}
          data-astro-prefetch="hover"
          className="w-full h-full flex items-center justify-center"
        >
          {/* Imagen Activa con object-contain para no recortar mangas ni laterales */}
          <GarmentImage name={nombre}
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
            className="w-full h-full object-contain"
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
              className="garment-prev"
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
              className="garment-next"
            >
              <span className="text-xs">›</span>
            </button>

            {/* Indicadores de mini-puntos en la base de la foto */}
            <div className="garment-slides">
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
                  aria-pressed={activeImgIndex === idx}
                />
              ))}
            </div>
          </>
        )}

        <div className="garment-status">
          {isSoldOut ? 'Agotado' : (
            <>
              {estadoComercial === 'preventa' && 'Preventa'}
              {estadoComercial === 'promocion' && 'Promoción'}
              {estadoComercial === 'oferta' && 'Oferta'}
              {estadoComercial === 'nuevo' && 'Nuevo'}
              {(estadoComercial === 'ninguno' || estadoComercial === 'disponible') && 'Disponible'}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleFavorite(id, slug, nombre);
          }}
          aria-label={isFav ? `Quitar ${nombre} de favoritos` : `Guardar ${nombre} en favoritos`}
          title={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
          className="garment-heart"
          aria-pressed={isFav}
        >
          <Heart size={17} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="garment-caption">
        <h3><a href={productUrl} onClick={handleCardClick}>{nombre}</a></h3>
        <strong>{formatCurrency(precio)}</strong>
        {subtitulo && <p>{subtitulo}</p>}
      </div>

      <div className="garment-order">
        <OptionPicker options={tallas} value={selectedTalla} onChange={setSelectedTalla}
          isDisabled={talla => isSoldOut || getStockForTalla(talla) <= 0} />

        <div className="garment-actions">
          {priorityChannel && (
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
              className="garment-inquiry"
            >
              {priorityChannel.type === 'whatsapp' ? (
                <MessageCircle className="w-4 h-4 text-store-accent" />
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
            className="garment-add" data-added={isAdded}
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
    </article>
  );
}
