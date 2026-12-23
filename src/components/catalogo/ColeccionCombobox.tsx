import React, { useState, useRef, useEffect, useId } from 'react';

export interface ColeccionItem {
  id: string;
  nombre: string;
  slug: string;
  count: number;
}

interface ColeccionComboboxProps {
  collections: ColeccionItem[];
  selectedSlug: string;
  totalCount: number;
  onSelect: (slug: string) => void;
}

export function ColeccionCombobox({
  collections,
  selectedSlug,
  totalCount,
  onSelect,
}: ColeccionComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  // Filtrar lista de colecciones según búsqueda interna
  const filteredCollections = collections.filter((c) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase().trim();
    return c.nombre.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
  });

  // Lista combinada: "Todas" como primer elemento + colecciones filtradas
  const allOption: ColeccionItem = {
    id: 'todas',
    nombre: 'Todas las colecciones',
    slug: 'todas',
    count: totalCount,
  };

  const showAllOption =
    !filterText.trim() ||
    'todas las colecciones'.includes(filterText.toLowerCase().trim()) ||
    'todas'.includes(filterText.toLowerCase().trim());

  const displayedOptions: ColeccionItem[] = showAllOption
    ? [allOption, ...filteredCollections]
    : filteredCollections;

  // Colección actualmente seleccionada
  const activeCollection =
    selectedSlug === 'todas'
      ? allOption
      : collections.find((c) => c.slug === selectedSlug) || allOption;

  // Cerrar al hacer clic fuera
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Foco automático en el buscador al abrir
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      setHighlightedIndex(-1);
    } else {
      setFilterText('');
    }
  }, [isOpen]);

  const handleSelect = (slug: string) => {
    onSelect(slug);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  // Manejo de teclado accesible
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev < displayedOptions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : displayedOptions.length - 1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < displayedOptions.length) {
        handleSelect(displayedOptions[highlightedIndex].slug);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative text-left select-none"
      onKeyDown={handleKeyDown}
    >
      {/* Botón Trigger del Combobox */}
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined}
        aria-label="Seleccionar colección de prendas"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full justify-between cursor-pointer" title={activeCollection.nombre}
      >
        <div className="flex items-center gap-2 min-w-0 pr-2">
          <span className="truncate">
            {activeCollection.slug === 'todas' ? (
              <>Todas<span className="hidden sm:inline"> las colecciones</span></>
            ) : activeCollection.nombre}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline font-mono text-xs text-store-accent">
            {activeCollection.count}
          </span>
          <svg
            className={`w-4 h-4 text-store-muted transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-store-accent' : ''
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </button>

      {/* Menú Desplegable con Búsqueda */}
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Lista de colecciones disponibles"
          className="absolute z-40 left-0 right-0 mt-1 bg-store-raised border border-store-edge/40 shadow-lg min-w-[min(20rem,calc(100vw-2rem))] max-h-72 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Input de filtro interactivo */}
          <div className="p-2.5 border-b border-store-border bg-store-panel flex items-center gap-2">
            <svg className="w-3.5 h-3.5 text-store-muted shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <label htmlFor="combobox-search-input" className="sr-only">
              Filtrar colecciones por nombre
            </label>
            <input
              ref={searchInputRef}
              id="combobox-search-input"
              name="filterColeccion"
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Buscar colección..."
              aria-label="Filtrar colecciones por nombre"
              className="w-full bg-transparent text-store-text font-mono text-xs placeholder:text-store-muted"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="text-store-muted hover:text-white font-mono text-xs px-1"
                aria-label="Limpiar búsqueda"
              >
                ✕
              </button>
            )}
          </div>

          {/* Lista de opciones accesibles */}
          <div className="overflow-y-auto py-1 scrollbar-thin-hover">
            {displayedOptions.length > 0 ? (
              displayedOptions.map((col, idx) => {
                const isSelected = selectedSlug === col.slug;
                const isHighlighted = highlightedIndex === idx;

                return (
                  <div
                    key={col.id}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(col.slug)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`min-h-[40px] px-3.5 py-2.5 flex items-center justify-between text-xs font-mono transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-store-action/15 text-store-accent border-l-2 border-store-edge'
                        : isHighlighted
                        ? 'bg-store-panel text-store-text'
                        : 'text-store-muted hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate pr-2">
                      {isSelected && (
                        <span className="w-1.5 h-1.5 rounded-full bg-store-action shrink-0"></span>
                      )}
                      <span className="truncate text-sm">
                        {col.nombre}
                      </span>
                    </div>

                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 shrink-0 ${
                        isSelected
                          ? 'bg-store-action text-store-ink font-bold'
                          : 'bg-store-panel text-[#888]'
                      }`}
                    >
                      {col.count} {col.count === 1 ? 'prenda' : 'prendas'}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs font-mono text-store-muted">
                No se encontraron colecciones con "{filterText}"
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
