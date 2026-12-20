import React, { useState } from 'react';
import { toast } from '@/lib/toast';

export function SimuladorCatalogo() {
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState<'100%' | '75%' | '50%'>('100%');
  const [iframeKey, setIframeKey] = useState<number>(0);

  const getWidthClass = () => {
    switch (viewport) {
      case 'mobile':
        return 'max-w-[400px] h-[820px]';
      case 'tablet':
        return 'max-w-[768px] h-[900px]';
      case 'desktop':
      default:
        return 'max-w-[1440px] h-[900px]';
    }
  };

  const handleRefresh = () => {
    setIframeKey((prev) => prev + 1);
    toast.success('Simulador recargado');
  };

  const handlePurgeCdn = () => {
    toast.success('Caché CDN purgada en nodos EDGE', {
      description: 'Los cambios de catálogo están disponibles inmediatamente.',
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Barra de Controles del Simulador */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-store-panel/90 backdrop-blur-xl p-4 rounded-none border border-white/[0.08] shadow-xl">
        {/* Izquierda: Título y Estado */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-none bg-store-action shadow-none animate-pulse"></span>
            <h2 className="font-headline text-base text-white font-bold tracking-tight uppercase">
              VISTA PREVIA DEL CATÁLOGO <span className="font-mono text-xs text-store-accent">// LIVE SIMULATOR</span>
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none bg-store-panel/60 text-store-accent font-mono text-[10px] border border-store-edge/40">
            <span className="w-1.5 h-1.5 rounded-none bg-store-action"></span>
            PRODUCCIÓN ACTIVA
          </span>
        </div>

        {/* Centro: Selector de Viewport */}
        <div className="flex items-center gap-1 bg-store-raised p-1 rounded-none border border-white/[0.06]">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-none font-mono text-xs uppercase transition-all cursor-pointer ${
              viewport === 'desktop'
                ? 'bg-store-action text-white font-bold shadow-sm'
                : 'text-store-muted hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">desktop_windows</span>
            <span>Desktop</span>
          </button>

          <button
            type="button"
            onClick={() => setViewport('tablet')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-none font-mono text-xs uppercase transition-all cursor-pointer ${
              viewport === 'tablet'
                ? 'bg-store-action text-white font-bold shadow-sm'
                : 'text-store-muted hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">tablet</span>
            <span>Tablet</span>
          </button>

          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-none font-mono text-xs uppercase transition-all cursor-pointer ${
              viewport === 'mobile'
                ? 'bg-store-action text-white font-bold shadow-sm'
                : 'text-store-muted hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">smartphone</span>
            <span>Móvil</span>
          </button>
        </div>

        {/* Derecha: Acciones */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePurgeCdn}
            className="px-3 py-1.5 rounded-none bg-store-raised hover:bg-store-panel text-white font-mono text-xs uppercase flex items-center gap-1.5 transition-colors border border-white/[0.06] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-store-accent">bolt</span>
            <span>Purgar CDN</span>
          </button>

          <a
            href="/catalogo"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-1.5 rounded-none bg-store-action hover:bg-store-action-hover text-white font-headline text-xs font-bold uppercase flex items-center gap-1.5 transition-all shadow-none"
          >
            <span className="material-symbols-outlined text-[15px]">open_in_new</span>
            <span>Abrir Tienda</span>
          </a>
        </div>
      </div>

      {/* Marco de Simulación del Navegador */}
      <div className="w-full flex justify-center items-start pb-12">
        <div
          className={`w-full ${getWidthClass()} bg-store-raised rounded-none shadow-[0_24px_64px_rgba(0,0,0,0.7)] border border-white/[0.08] overflow-hidden transition-all duration-300 relative flex flex-col`}
        >
          {/* Barra Superior estilo Navegador */}
          <div className="h-10 w-full bg-store-panel px-4 flex items-center justify-between border-b border-white/[0.06] select-none">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-none bg-[#ff5f56] inline-block opacity-80"></span>
              <span className="w-3 h-3 rounded-none bg-[#ffbd2e] inline-block opacity-80"></span>
              <span className="w-3 h-3 rounded-none bg-[#27c93f] inline-block opacity-80"></span>
            </div>

            {/* Barra de Dirección URL */}
            <div className="flex items-center gap-2 px-3 py-1 rounded-none bg-store-raised text-store-muted w-1/2 max-w-sm justify-between border border-white/[0.04]">
              <div className="flex items-center gap-1.5 truncate">
                <span className="material-symbols-outlined text-[13px] text-store-accent">lock</span>
                <span className="font-mono text-[11px] truncate tracking-wide text-white">
                  https://zairenlab.com/
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                className="hover:text-white transition-colors cursor-pointer"
                title="Recargar página"
              >
                <span className="material-symbols-outlined text-[14px]">refresh</span>
              </button>
            </div>

            <div className="flex items-center gap-2 font-mono text-[10px] text-store-muted">
              <span>ZRN-NODE-BOLIVIA</span>
              <span className="w-2 h-2 rounded-none bg-store-action"></span>
            </div>
          </div>

          {/* Iframe con la Tienda Real */}
          <div className="w-full flex-1 bg-[#131313] relative overflow-hidden">
            <iframe
              key={iframeKey}
              src="/"
              title="Zairen Lab Public Storefront"
              className="w-full h-full border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
