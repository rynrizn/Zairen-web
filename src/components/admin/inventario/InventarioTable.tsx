import React from 'react';
import type { InventarioItem } from './ProductoEditor';

interface InventarioTableProps {
  items: InventarioItem[];
  selectedId?: string;
  onSelect: (item: InventarioItem) => void;
}

export function InventarioTable({ items, selectedId, onSelect }: InventarioTableProps) {
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const total = Object.values(item.stock).reduce((a, b) => a + b, 0);
        const isSelected = selectedId === item.id;
        const sinColeccion = !item.coleccion || item.coleccion.trim() === '' || item.coleccion.toLowerCase() === 'sin colección';

        return (
          <div
            key={item.id}
            onClick={() => onSelect(item)}
            className={`p-3.5 rounded-none space-y-2.5 transition-all cursor-pointer border ${
              isSelected
                ? 'bg-store-panel border-store-edge shadow-none'
                : 'bg-store-raised/70 hover:bg-store-panel border-white/[0.04]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-14 rounded-none overflow-hidden shrink-0 bg-store-panel border border-white/[0.06]">
                <img src={item.imagen} alt={item.nombre} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-store-accent">{item.sku}</span>
                  <div className="flex items-center gap-1.5">
                    {sinColeccion && (
                      <span
                        className="px-1.5 py-0.5 rounded-none font-mono text-[9px] uppercase font-bold bg-store-panel text-store-accent border border-store-edge/40"
                        title="Oculto del catálogo público"
                      >
                        Sin Colección
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-none font-mono text-[10px] uppercase font-bold ${
                        total === 0
                          ? 'bg-store-panel text-store-accent'
                          : total <= 8
                          ? 'bg-store-panel text-store-accent'
                          : 'bg-store-panel text-store-accent'
                      }`}
                    >
                      {total === 0 ? 'Agotado' : total <= 8 ? 'Pocas Uds' : 'Disponible'}
                    </span>
                  </div>
                </div>
                <h3 className="font-headline text-xs font-bold text-store-text truncate mt-0.5">
                  {item.nombre}
                </h3>
                <p className="font-mono text-[10px] text-store-muted truncate">
                  {sinColeccion ? 'Sin colección asignada' : item.coleccion}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/[0.04]">
              <div className="flex items-center gap-1 font-mono text-[10px]">
                <span className="bg-store-panel px-1.5 py-0.5 rounded text-store-text">S: {item.stock.S}</span>
                <span className="bg-store-panel px-1.5 py-0.5 rounded text-store-text">M: {item.stock.M}</span>
                <span className="bg-store-panel px-1.5 py-0.5 rounded text-store-text">L: {item.stock.L}</span>
                <span className="bg-store-panel px-1.5 py-0.5 rounded text-store-text">XL: {item.stock.XL}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-white">{total} uds</span>
                <button
                  type="button"
                  className="w-7 h-7 rounded-none bg-store-action text-white flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">edit</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
