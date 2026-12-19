import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { $favorites } from '../../stores/favoritesStore';
import { Ruler, Heart, X, Shirt, ArrowUpRight } from 'lucide-react';
import { siteConfig } from '../../config/site';
import { TarjetaPolera, type TarjetaPoleraProps } from './TarjetaPolera';
import { GuiaTallasModal } from './GuiaTallasModal';
import { ColeccionCombobox } from './ColeccionCombobox';
import { ModalDetalleProducto } from './ModalDetalleProducto';

interface CatalogoGridProps {
  initialProducts: TarjetaPoleraProps[];
  collections: Array<{ id: string; nombre: string; slug: string }>;
}

/**
 * Coincidencia exacta de colección para evitar colisiones de subcadenas
 * (ejemplo: 'ESSENTIALS' vs 'ESSENTIALS - DC').
 */
function matchesProductCollection(
  product: TarjetaPoleraProps,
  col: { id: string; nombre: string; slug: string }
): boolean {
  // 1. Coincidencia directa por ID de base de datos
  if (product.idColeccion && col.id && product.idColeccion === col.id) {
    return true;
  }
  // 2. Coincidencia directa por slug
  if (
    product.coleccionSlug &&
    col.slug &&
    product.coleccionSlug.toLowerCase() === col.slug.toLowerCase()
  ) {
    return true;
  }
  // 3. Coincidencia normalizada estricta (slug o nombre idéntico, sin .includes parciales)
  const normColSlug = (col.slug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normColName = (col.nombre || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normProdSlug = (product.coleccionSlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normProdName = (product.coleccion || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  if (normProdSlug && normColSlug && normProdSlug === normColSlug) return true;
  if (normProdName && normColName && normProdName === normColName) return true;

  return false;
}

export function CatalogoGrid({ initialProducts, collections }: CatalogoGridProps) {
  const [selectedCollection, setSelectedCollection] = useState<string>('todas');
  const [commercialFilter, setCommercialFilter] = useState<string>('todos');
  const favorites = useStore($favorites);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'recientes' | 'precio-asc' | 'precio-desc' | 'nombre-asc' | 'nombre-desc' | 'disponibles'>('recientes');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [mobileDensity, setMobileDensity] = useState<'compact' | 'large'>('compact');
  const [isGuiaOpen, setIsGuiaOpen] = useState<boolean>(false);
  const [selectedProductForModal, setSelectedProductForModal] = useState<TarjetaPoleraProps | null>(null);
  const originCardElementRef = useRef<HTMLElement | null>(null);

  // Sincronizar filtro de favoritos vía evento o URL
  useEffect(() => {
    const handleFav = () => setCommercialFilter('favoritos');
    window.addEventListener('zairen-filter-favorites', handleFav);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('filtro') === 'favoritos') {
        setCommercialFilter('favoritos');
      }
    }
    return () => window.removeEventListener('zairen-filter-favorites', handleFav);
  }, []);

  // Abrir modal e interceptar URL con pushState
  const handleOpenProductModal = (product: TarjetaPoleraProps, targetEl?: HTMLElement) => {
    originCardElementRef.current = targetEl || null;
    setSelectedProductForModal(product);
    if (typeof window !== 'undefined') {
      const productPath = `/producto/${product.slug || product.id}`;
      window.history.pushState({ ...window.history.state, zairenCatalogModal: true }, '', productPath);
    }
  };

  // Cerrar modal y restaurar URL
  const handleCloseProductModal = () => {
    setSelectedProductForModal(null);
    if (typeof window !== 'undefined') {
      if (window.history.state?.zairenCatalogModal) window.history.back();
    }
  };

  // Escuchar popstate para sincronización con historial (Atrás/Adelante)
  useEffect(() => {
    const handlePopStateModal = () => {
      if (window.location.pathname.startsWith('/producto/')) {
        const slugOrId = window.location.pathname.replace('/producto/', '').replace(/\/$/, '');
        const found = initialProducts.find((p) => p.slug === slugOrId || p.id === slugOrId);
        if (found) {
          setSelectedProductForModal(found);
        }
      } else {
        setSelectedProductForModal(null);
      }
    };
    window.addEventListener('popstate', handlePopStateModal);
    return () => window.removeEventListener('popstate', handlePopStateModal);
  }, [initialProducts]);

  // Si el usuario carga directamente /producto/[slug] en una navegación de cliente
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/producto')) {
      const slugOrId = window.location.pathname.replace('/producto/', '').replace(/\/$/, '');
      const found = initialProducts.find((p) => p.slug === slugOrId || p.id === slugOrId);
      if (found) {
        setSelectedProductForModal(found);
      }
    }
  }, [initialProducts]);


  // 1. Sincronización inicial con URL query param ?coleccion=<slug>
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const colFromUrl = params.get('coleccion');
    if (colFromUrl) {
      const match = collections.find(
        (c) => c.slug === colFromUrl || c.slug.toLowerCase() === colFromUrl.toLowerCase()
      );
      if (match) {
        setSelectedCollection(match.slug);
      } else if (colFromUrl === 'todas') {
        setSelectedCollection('todas');
      }
    }
  }, [collections]);

  // 2. Escuchar cambios de historial en el navegador (botón Atrás / Adelante)
  useEffect(() => {
    const handlePopState = () => {
      if (window.location.pathname.replace(/\/$/, '') !== '/catalogo') return;
      const params = new URLSearchParams(window.location.search);
      const col = params.get('coleccion')?.toLowerCase();
      setSelectedCollection(collections.find((item) => item.slug.toLowerCase() === col)?.slug ?? 'todas');
      if (params.get('filtro') === 'favoritos') setCommercialFilter('favoritos');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [collections]);

  // 3. Handler de selección con sincronización pushState
  const handleCollectionSelect = (slug: string) => {
    setSelectedCollection(slug);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (slug === 'todas') {
      url.searchParams.delete('coleccion');
    } else {
      url.searchParams.set('coleccion', slug);
    }
    window.history.pushState({}, '', url.toString());
  };

  // 4. Calcular colecciones disponibles con conteo real de prendas activas
    // Conteo de prendas por estado comercial real
  const commercialCounts = useMemo(() => {
    const counts: Record<string, number> = {
      todos: initialProducts.length,
      preventa: 0,
      nuevo: 0,
      promocion: 0,
      oferta: 0,
    };
    initialProducts.forEach((p) => {
      const st = p.estadoComercial;
      if (st && counts[st] !== undefined) {
        counts[st]++;
      }
    });
    return counts;
  }, [initialProducts]);

  const collectionsWithCount = useMemo(() => {
    return collections
      .map((col) => {
        const count = initialProducts.filter((p) => matchesProductCollection(p, col)).length;
        return {
          id: col.id,
          nombre: col.nombre.split('//')[0]?.trim() || col.nombre,
          slug: col.slug,
          count,
        };
      })
      .filter((c) => c.count > 0 && !c.slug.includes('sin-coleccion'));
  }, [collections, initialProducts]);


  // Filtrado y ordenamiento reactivo
  const filteredProducts = useMemo(() => {
    return initialProducts
      .filter((p) => {
        // Filtro por colección (coincidencia exacta por ID, slug o nombre, sin colisión de subcadenas)
        if (selectedCollection !== 'todas') {
          const activeCol = collections.find(
            (c) => c.slug === selectedCollection || c.id === selectedCollection
          );
          if (activeCol) {
            if (!matchesProductCollection(p, activeCol)) return false;
          } else {
            const selNorm = selectedCollection.toLowerCase().replace(/[^a-z0-9]/g, '');
            const prodColNorm = (p.coleccion || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const prodSlugNorm = ((p as any).coleccionSlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            const match =
              (p as any).idColeccion === selectedCollection ||
              (p as any).coleccionSlug === selectedCollection ||
              prodSlugNorm === selNorm ||
              prodColNorm === selNorm;
            if (!match) return false;
          }
        }

        // Filtro por estado comercial
        if (commercialFilter === 'favoritos') {
          const isFav = favorites.includes(p.id) || (!!p.slug && favorites.includes(p.slug));
          if (!isFav) return false;
        } else if (commercialFilter !== 'todos') {
          if (commercialFilter === 'ofertas') {
            if (p.estadoComercial !== 'oferta' && p.estadoComercial !== 'promocion') return false;
          } else if (p.estadoComercial !== commercialFilter) {
            return false;
          }
        }

        // Búsqueda por texto (nombre, colección, subtítulo, sku)
        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase().trim();
          const matchName = p.nombre.toLowerCase().includes(q);
          const matchSub = p.subtitulo?.toLowerCase().includes(q);
          const matchCol = p.coleccion.toLowerCase().includes(q);
          const matchSlug = p.slug?.toLowerCase().includes(q);
          if (!matchName && !matchSub && !matchCol && !matchSlug) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'disponibles') {
          const aHasStock = (a.stockDisponible ?? 0) > 0 ? 1 : 0;
          const bHasStock = (b.stockDisponible ?? 0) > 0 ? 1 : 0;
          if (aHasStock !== bHasStock) return bHasStock - aHasStock;
        }
        if (sortBy === 'precio-asc') return a.precio - b.precio;
        if (sortBy === 'precio-desc') return b.precio - a.precio;
        if (sortBy === 'nombre-asc') return a.nombre.localeCompare(b.nombre);
        if (sortBy === 'nombre-desc') return b.nombre.localeCompare(a.nombre);
        return 0;
      });
  }, [initialProducts, selectedCollection, commercialFilter, searchQuery, sortBy, collections]);

  // Agrupación por colecciones con prendas agotadas al final de cada sección
  const sections = useMemo(() => {
    const sortByStockAndConfig = (prods: TarjetaPoleraProps[]) => {
      return [...prods].sort((a, b) => {
        const aSoldOut = (a.stockDisponible ?? 0) <= 0 || a.estadoComercial === 'agotado';
        const bSoldOut = (b.stockDisponible ?? 0) <= 0 || b.estadoComercial === 'agotado';
        if (aSoldOut !== bSoldOut) return aSoldOut ? 1 : -1;
        return 0;
      });
    };

    // Si se seleccionó una colección específica, mostrar solo esa sección
    if (selectedCollection !== 'todas') {
      const activeCol = collections.find((c) => c.slug === selectedCollection || c.id === selectedCollection);
      const name = activeCol ? (activeCol.nombre.split('//')[0]?.trim() || activeCol.nombre) : selectedCollection;
      return [
        {
          id: selectedCollection,
          name: name.toUpperCase(),
          products: sortByStockAndConfig(filteredProducts),
        },
      ];
    }

    // Modo "todas": agrupar según colecciones registradas
    const grouped: Array<{ id: string; name: string; products: TarjetaPoleraProps[] }> = [];
    // Conjunto para garantizar que ninguna prenda se repita en más de una sección
    const usedProductIds = new Set<string>();

    collections.forEach((col) => {
      const colProducts = filteredProducts.filter((p) => {
        if (usedProductIds.has(p.id)) return false;
        return matchesProductCollection(p, col);
      });

      if (colProducts.length > 0) {
        colProducts.forEach((p) => usedProductIds.add(p.id));
        grouped.push({
          id: col.slug,
          name: (col.nombre.split('//')[0]?.trim() || col.nombre).toUpperCase(),
          products: sortByStockAndConfig(colProducts),
        });
      }
    });

    // Productos que no coincidieron con colecciones registradas: agrupar por su propia coleccion
    const remaining = filteredProducts.filter((p) => !usedProductIds.has(p.id));
    if (remaining.length > 0) {
      const byColName = new Map<string, TarjetaPoleraProps[]>();
      remaining.forEach((p) => {
        const colKey = p.coleccion || 'COLECCIÓN PRINCIPAL';
        if (!byColName.has(colKey)) byColName.set(colKey, []);
        byColName.get(colKey)!.push(p);
      });
      byColName.forEach((prods, colName) => {
        prods.forEach((p) => usedProductIds.add(p.id));
        grouped.push({
          id: colName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          name: colName.toUpperCase(),
          products: sortByStockAndConfig(prods),
        });
      });
    }

    return grouped;
  }, [filteredProducts, selectedCollection, collections]);

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const areAllCollapsed = sections.length > 0 && sections.every((s) => collapsedSections[s.id]);

  const toggleAllSections = () => {
    if (areAllCollapsed) {
      setCollapsedSections({});
    } else {
      const next: Record<string, boolean> = {};
      sections.forEach((s) => {
        next[s.id] = true;
      });
      setCollapsedSections(next);
    }
  };

  return (
    <section id="catalogo" className="w-full max-w-[1440px] mx-auto px-4 md:px-12 py-16 scroll-mt-20">
      {/* ========================================================== */}
      {/* 1. HERO ZEN OFICIAL ABIERTO Y TIPOGRAFÍA BILINGÜE         */}
      {/* ========================================================== */}
      <div className="relative flex flex-col justify-center mb-8 py-6 sm:py-8">
        {/* Halo de Brillo Radial Difuso Completo (Sin cortes de overflow) */}
        <div className="absolute right-0 sm:right-6 md:right-10 top-1/2 -translate-y-1/2 w-48 sm:w-60 md:w-72 h-48 sm:h-60 md:h-72 bg-[radial-gradient(ellipse_at_center,_rgba(184,149,79,0.25)_0%,_rgba(184,149,79,0.08)_45%,_transparent_75%)] pointer-events-none z-0 blur-xl select-none" />

        {/* Isotipo Hexagonal Watermark (Entero, sin cortes, con opacidad visible y resplandor carmesí completo) */}
        <div className="absolute right-2 sm:right-6 md:right-10 top-1/2 -translate-y-1/2 pointer-events-none z-0 opacity-55 select-none h-32 w-32 sm:h-40 sm:w-40 md:h-48 md:w-48 filter contrast-110 drop-shadow-[0_0_28px_rgba(184,149,79,0.5)]">
          <img
            src="/brand/zairen-isotipo-claro.svg"
            alt="Zairen Lab Isotipo Hexagonal"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Tipografía de Cabecera al Frente */}
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-none bg-store-action"></span>
            <span className="text-[11px] font-mono text-store-accent uppercase tracking-widest font-bold">
              CATÁLOGO OFICIAL
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold font-display tracking-tight text-store-text uppercase">
            ZAIREN <span className="font-normal tracking-wider font-['Noto_Sans_JP',sans-serif]" style={{ color: '#DC143C', WebkitTextStroke: '1.5px #B8954F', paintOrder: 'stroke fill' }}>ザイレン</span>
          </h1>
          <p className="text-xs sm:text-sm font-mono text-store-muted tracking-wider pt-1">
            Evolving Without Losing Identity
          </p>
        </div>
      </div>

      {/* ========================================================== */}
      {/* 2. BARRA DE FILTROS, SCROLLBAR FINA Y BUSCADOR             */}
      {/* ========================================================== */}
      <div className="flex flex-col gap-3.5 mb-6">
        {/* Fila del Buscador + Botón Personalizar Polera (CustomyTee) */}
        <div className="flex flex-col sm:flex-row items-stretch gap-2.5 w-full">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="catalogo-search-input" className="sr-only">
              Buscar prenda o colección
            </label>
            <input
              id="catalogo-search-input"
              name="search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar prenda o colección..."
              className="w-full h-11 bg-store-raised border border-store-border focus:border-store-edge rounded-none px-4 py-2.5 pr-11 text-xs md:text-sm font-mono text-store-text placeholder:text-store-muted focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 text-xs text-store-muted hover:text-white cursor-pointer flex items-center justify-center transition-colors"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <a
            href={siteConfig.customizerUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Crea tu propio diseño en una polera con CustomyTee"
            className="customizer-cta-btn group h-11 px-4 sm:px-5 rounded-none font-mono text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 shrink-0 transition-all cursor-pointer"
          >
            <Shirt className="w-4 h-4 text-store-accent group-hover:text-white transition-colors shrink-0" />
            <span className="whitespace-nowrap">Personalizar Polera</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </a>
        </div>

        {/* Fila de Controles: Colección Combobox + Orden + Guía de Tallas + Densidad */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Selector de Colección Accesible en Combobox */}
          <div className="flex-1 sm:flex-initial">
            <ColeccionCombobox
              collections={collectionsWithCount}
              selectedSlug={selectedCollection}
              totalCount={initialProducts.length}
              onSelect={handleCollectionSelect}
            />
          </div>

          {/* Selector de Orden, Tallas y Densidad */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap">
            <label htmlFor="catalogo-sort-select" className="sr-only">
              Ordenar catálogo por
            </label>
            <select
              id="catalogo-sort-select"
              name="sortBy"
              aria-label="Ordenar catálogo por"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-10 sm:h-9 bg-store-raised border border-store-border text-store-text text-xs font-mono rounded-none px-3 py-2 focus:outline-none focus:border-store-edge cursor-pointer flex-1 sm:flex-initial"
            >
              <option value="recientes">Más Recientes</option>
              <option value="disponibles">Disponibles Primero</option>
              <option value="precio-asc">Precio: Menor a Mayor</option>
              <option value="precio-desc">Precio: Mayor a Menor</option>
              <option value="nombre-asc">Nombre: A - Z</option>
              <option value="nombre-desc">Nombre: Z - A</option>
            </select>

            {/* Botón Guía de Tallas */}
            <button
              type="button"
              onClick={() => setIsGuiaOpen(true)}
              title="Ver medidas en centímetros de prendas"
              className="h-10 sm:h-9 px-3 py-2 bg-store-raised hover:bg-store-panel border border-store-border hover:border-store-edge text-store-text text-xs font-mono rounded-none flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Ruler className="w-4 h-4 text-store-accent" />
              <span className="hidden sm:inline">Guía de Tallas</span>
              <span className="sm:hidden">Tallas</span>
            </button>

            {/* Toggle de Densidad Móvil (1 o 2 columnas) */}
            <div className="flex sm:hidden items-center bg-store-raised border border-store-border p-0.5 shrink-0 h-10">
              <button
                type="button"
                onClick={() => setMobileDensity('compact')}
                title="2 Columnas compactas"
                className={`h-full px-2.5 text-[10px] font-mono uppercase cursor-pointer flex items-center justify-center ${
                  mobileDensity === 'compact' ? 'bg-store-action text-store-ink font-bold' : 'text-store-muted'
                }`}
              >
                2 Col
              </button>
              <button
                type="button"
                onClick={() => setMobileDensity('large')}
                title="1 Columna grande"
                className={`h-full px-2.5 text-[10px] font-mono uppercase cursor-pointer flex items-center justify-center ${
                  mobileDensity === 'large' ? 'bg-store-action text-store-ink font-bold' : 'text-store-muted'
                }`}
              >
                1 Col
              </button>
            </div>

            {/* Botón Global para Contraer / Expandir Todas las Secciones */}
            {sections.length > 1 && (
              <button
                type="button"
                onClick={toggleAllSections}
                title={areAllCollapsed ? 'Expandir todas las secciones' : 'Contraer todas las secciones'}
                className="h-10 sm:h-9 px-3 py-2 bg-store-raised hover:bg-store-panel border border-store-border hover:border-store-edge text-store-text text-xs font-mono rounded-none flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <span className="text-store-accent font-bold">{areAllCollapsed ? '⊞' : '⊟'}</span>
                <span className="hidden sm:inline">{areAllCollapsed ? 'Expandir Todo' : 'Contraer Todo'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================== */}
      {/* 3. FILTROS COMERCIALES DINÁMICOS CON CONTEO REAL */}
      {/* ========================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8 pb-3 border-b border-white/[0.04]">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin-hover">
          {/* Filtro Todos (Siempre visible) */}
          <button
            type="button"
            onClick={() => setCommercialFilter('todos')}
            className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap ${
              commercialFilter === 'todos'
                ? 'bg-store-action text-store-ink border-store-edge'
                : 'bg-store-raised text-store-muted hover:text-white border-store-border'
            }`}
          >
            Todos ({commercialCounts.todos})
          </button>

          {/* Filtro Favoritos */}
          <button
            type="button"
            onClick={() => setCommercialFilter('favoritos')}
            className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap flex items-center gap-1.5 ${
              commercialFilter === 'favoritos'
                ? 'bg-store-action text-store-ink border-store-edge shadow-[0_0_10px_rgba(184,149,79,0.5)]'
                : 'bg-store-raised text-store-muted hover:text-store-accent border-store-border'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${commercialFilter === 'favoritos' || favorites.length > 0 ? 'fill-current text-store-accent' : ''} ${commercialFilter === 'favoritos' ? 'text-store-text fill-white' : ''}`} />
            <span>Favoritos ({favorites.length})</span>
          </button>

          {/* Filtro Pre-Order (Solo si hay prendas en preventa) */}
          {commercialCounts.preventa > 0 && (
            <button
              type="button"
              onClick={() => setCommercialFilter('preventa')}
              className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap ${
                commercialFilter === 'preventa'
                  ? 'bg-[#6d28d9] text-store-text border-[#8b5cf6] shadow-[0_0_10px_rgba(139,92,246,0.5)]'
                  : 'bg-store-raised text-store-muted hover:text-white border-store-border'
              }`}
            >
              Pre-Order ({commercialCounts.preventa})
            </button>
          )}

          {/* Filtro Nuevo Drop (Solo si hay prendas nuevas) */}
          {commercialCounts.nuevo > 0 && (
            <button
              type="button"
              onClick={() => setCommercialFilter('nuevo')}
              className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap ${
                commercialFilter === 'nuevo'
                  ? 'bg-[#047857] text-store-text border-[#10b981] shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                  : 'bg-store-raised text-store-muted hover:text-white border-store-border'
              }`}
            >
              Nuevo Drop ({commercialCounts.nuevo})
            </button>
          )}

          {/* Filtro Promoción (Solo si hay prendas en promoción) */}
          {commercialCounts.promocion > 0 && (
            <button
              type="button"
              onClick={() => setCommercialFilter('promocion')}
              className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap ${
                commercialFilter === 'promocion'
                  ? 'bg-store-action text-store-ink border-store-edge shadow-[0_0_10px_rgba(184,149,79,0.5)]'
                  : 'bg-store-raised text-store-muted hover:text-white border-store-border'
              }`}
            >
              Promoción ({commercialCounts.promocion})
            </button>
          )}

          {/* Filtro Oferta (Solo si hay prendas en oferta) */}
          {commercialCounts.oferta > 0 && (
            <button
              type="button"
              onClick={() => setCommercialFilter('oferta')}
              className={`px-3 py-1 rounded-none text-[11px] font-mono uppercase tracking-wider font-bold transition-all cursor-pointer border whitespace-nowrap ${
                commercialFilter === 'oferta'
                  ? 'bg-[#b91c1c] text-white border-[#ef4444] shadow-[0_0_10px_rgba(239,68,68,0.4)]'
                  : 'bg-store-raised text-store-muted hover:text-white border-store-border'
              }`}
            >
              Oferta ({commercialCounts.oferta})
            </button>
          )}
        </div>
      </div>

      {/* ========================================================== */}
      {/* 4. SECCIONES COLAPSABLES POR COLECCIÓN (Estilo CatalogoV0) */}
      {/* ========================================================== */}
      {filteredProducts.length > 0 ? (
        <div className="space-y-12">
          {sections.map((section, secIdx) => {
            const isCollapsed = Boolean(collapsedSections[section.id]);
            return (
              <div
                key={section.id}
                className={`section-collapsible ${
                  secIdx > 0 ? '[content-visibility:auto] [contain-intrinsic-size:1px_500px]' : ''
                }`}
              >
                {/* Encabezado de Sección Colapsable */}
                <div
                  onClick={() => toggleSection(section.id)}
                  className="flex items-center justify-between p-4 md:px-6 md:py-4 bg-store-raised/90 backdrop-blur-md border border-white/[0.08] hover:border-store-edge/50 transition-all cursor-pointer select-none group mb-5 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-2.5 h-2.5 bg-store-action"></span>
                    <h3 className="font-display font-bold text-base md:text-lg uppercase tracking-wider text-store-text group-hover:text-white transition-colors">
                      {section.name}
                    </h3>
                    <span className="px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider bg-store-panel text-store-accent border border-white/[0.06]">
                      {section.products.length} {section.products.length === 1 ? 'PRENDA' : 'PRENDAS'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-store-muted group-hover:text-white transition-colors">
                    <span className="text-[10px] font-mono uppercase tracking-wider hidden sm:inline">
                      {isCollapsed ? 'MOSTRAR' : 'CONTRAER'}
                    </span>
                    <svg
                      className={`w-4 h-4 transition-transform duration-300 ${isCollapsed ? '' : 'rotate-180'}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>

                {/* Cuadrícula de Prendas de la Sección */}
                {!isCollapsed && (
                  <div
                    className={`grid ${
                      mobileDensity === 'compact' ? 'grid-cols-2' : 'grid-cols-1'
                    } sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 animate-in fade-in duration-200`}
                  >
                    {section.products.map((producto, prodIdx) => (
                      <TarjetaPolera
                        key={producto.id}
                        {...producto}
                        priority={secIdx === 0 && prodIdx === 0}
                        onSelectProduct={handleOpenProductModal}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Estado Vacío Ortogonal */
        <div className="text-center py-20 px-4 rounded-none bg-store-raised border border-store-border">
          <div className="w-12 h-12 rounded-none bg-store-panel text-store-accent flex items-center justify-center mx-auto mb-3 font-mono text-xl border border-store-edge/30">
            ∅
          </div>
          <h3 className="text-lg font-bold font-display uppercase text-store-text mb-1">
            No se encontraron prendas
          </h3>
          <p className="text-xs font-mono text-store-muted max-w-sm mx-auto">
            Prueba ajustando el término de búsqueda o cambiando el filtro de colección.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCollection('todas');
              setCommercialFilter('todos');
              setSearchQuery('');
              setSortBy('recientes');
            }}
            className="mt-4 px-5 py-2 rounded-none bg-store-action hover:bg-store-action-hover text-store-ink text-xs font-mono uppercase tracking-wider font-bold cursor-pointer border border-store-edge"
          >
            Restablecer Filtros
          </button>
        </div>
      )}

      {/* Modal de Guía de Tallas */}
      <GuiaTallasModal isOpen={isGuiaOpen} onClose={() => setIsGuiaOpen(false)} />

      {/* Modal Ficha Completa de Producto (Fase 7) */}
      <ModalDetalleProducto
        isOpen={Boolean(selectedProductForModal)}
        onClose={handleCloseProductModal}
        product={selectedProductForModal}
        originRef={originCardElementRef.current}
      />
    </section>
  );
}
