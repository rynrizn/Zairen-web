import { Shuffle } from '../ui/Shuffle';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { $favorites } from '../../stores/favoritesStore';
import { Ruler, Heart, X, Shirt, ArrowUpRight, Search, Minus, Plus, Square, Grid2X2 } from 'lucide-react';
import '../../styles/catalog.css';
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
      window.history.pushState({ modalOpen: true, id: product.id, catalogUrl: window.location.href }, '', productPath);
    }
  };

  // Cerrar modal y restaurar URL
  const handleCloseProductModal = () => {
    setSelectedProductForModal(null);
    if (typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/producto')) {
        const catalogUrl = window.history.state?.catalogUrl || '/catalogo';
        window.history.replaceState({}, '', catalogUrl);
      }
    }
  };

  // Escuchar popstate para sincronización con historial (Atrás/Adelante)
  useEffect(() => {
    const handlePopStateModal = () => {
      if (window.location.pathname.startsWith('/producto')) {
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
      const params = new URLSearchParams(window.location.search);
      const col = params.get('coleccion') || 'todas';
      setSelectedCollection(col);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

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
  }, [initialProducts, selectedCollection, commercialFilter, searchQuery, sortBy, collections, favorites]);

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

  const filters = [
    ['todos', 'Todo', commercialCounts.todos],
    ['favoritos', 'Favoritos', favorites.length],
    ['preventa', 'Preventa', commercialCounts.preventa],
    ['nuevo', 'Nuevo', commercialCounts.nuevo],
    ['promocion', 'Promoción', commercialCounts.promocion],
    ['oferta', 'Oferta', commercialCounts.oferta],
  ] as const;

  return (
    <section id="catalogo" className="mx-auto w-full max-w-[1440px] px-4 md:px-12 pt-6 pb-16 scroll-mt-24">
      <header className="catalog-mast">
        <h1><Shuffle text="Catálogo" /><span className="catalog-kana" aria-hidden="true">ザイレン</span></h1>
        <a href={siteConfig.customizerUrl} target="_blank" rel="noopener noreferrer">
          <Shirt size={17} /> Personalizar polera <ArrowUpRight size={16} />
        </a>
      </header>

      <div className="catalog-tools">
        <div className="catalog-search">
          <Search size={18} aria-hidden />
          <label htmlFor="catalogo-search-input" className="sr-only">Buscar prenda o colección</label>
          <input id="catalogo-search-input" name="search" type="text" value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar prenda o colección" />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} aria-label="Limpiar búsqueda">
              <X size={16} />
            </button>
          )}
        </div>
        <ColeccionCombobox collections={collectionsWithCount} selectedSlug={selectedCollection}
          totalCount={initialProducts.length} onSelect={handleCollectionSelect} />
        <select id="catalogo-sort-select" name="sortBy" aria-label="Ordenar catálogo por"
          value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
          <option value="recientes">Más recientes</option>
          <option value="disponibles">Disponibles primero</option>
          <option value="precio-asc">Precio de menor a mayor</option>
          <option value="precio-desc">Precio de mayor a menor</option>
          <option value="nombre-asc">Nombre de A a Z</option>
          <option value="nombre-desc">Nombre de Z a A</option>
        </select>
        <button type="button" onClick={() => setIsGuiaOpen(true)} className="catalog-guide">
          <Ruler size={17} /> Guía de tallas
        </button>
        <div className="catalog-density sm:hidden" role="group" aria-label="Columnas">
          <button type="button" onClick={() => setMobileDensity('large')}
            aria-label="Una columna" aria-pressed={mobileDensity === 'large'}><Square size={17} /></button>
          <button type="button" onClick={() => setMobileDensity('compact')}
            aria-label="Dos columnas" aria-pressed={mobileDensity === 'compact'}><Grid2X2 size={17} /></button>
        </div>
      </div>

      <div className="catalog-index">
        <div className="catalog-filters" role="group" aria-label="Filtrar prendas">
          {filters.map(([key, label, count]) => (count > 0 || key === 'todos' || key === 'favoritos') && (
            <button type="button" key={key} aria-pressed={commercialFilter === key}
              onClick={() => setCommercialFilter(key)}>
              {key === 'favoritos' && <Heart size={15} />} {label} <span>{count}</span>
            </button>
          ))}
        </div>
        {sections.length > 1 && (
          <button type="button" onClick={toggleAllSections} className="catalog-toggle">
            {areAllCollapsed ? <Plus size={16} /> : <Minus size={16} />}
            <span>{areAllCollapsed ? 'Expandir todo' : 'Contraer todo'}</span>
          </button>
        )}
      </div>
      <p className="sr-only" role="status">{filteredProducts.length} prendas encontradas</p>

      {filteredProducts.length > 0 ? (
        <div className="space-y-6">
          {sections.map((section, secIdx) => {
            const isCollapsed = Boolean(collapsedSections[section.id]);
            return (
              <div
                key={section.id}
                className={`section-collapsible ${
                  secIdx > 0 ? '[content-visibility:auto] [contain-intrinsic-size:1px_500px]' : ''
                }`}
              >
                <h2>
                  <button className="catalog-section" type="button" aria-expanded={!isCollapsed}
                    onClick={() => toggleSection(section.id)}>
                    <span>{section.name}</span>
                    <small>{section.products.length} {section.products.length === 1 ? 'prenda' : 'prendas'}</small>
                    {isCollapsed ? <Plus size={19} /> : <Minus size={19} />}
                  </button>
                </h2>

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
            Restablecer filtros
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
