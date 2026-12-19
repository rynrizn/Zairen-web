import React, { useState, useEffect } from 'react';
import { useStore } from '@nanostores/react';
import { $favorites } from '../../stores/favoritesStore';
import { Heart } from 'lucide-react';

export function FavoritesBadge() {
  const [mounted, setMounted] = useState<boolean>(false);
  const favorites = useStore($favorites);
  const count = mounted ? favorites.length : 0;

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window === 'undefined') return;

    if (window.location.pathname === '/' || window.location.pathname === '/catalogo') {
      window.dispatchEvent(new CustomEvent('zairen-filter-favorites'));
      const catEl = document.getElementById('catalogo') || document.querySelector('section');
      if (catEl) {
        catEl.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      window.location.href = '/?filtro=favoritos#catalogo';
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Ver Prendas Favoritas (${count})`}
      title="Ver mis favoritos"
      className="relative flex items-center justify-center w-9 h-9 rounded-none bg-store-raised hover:bg-store-panel text-store-text hover:text-store-accent border border-store-border hover:border-store-edge transition-all cursor-pointer group active:scale-95"
    >
      <Heart
        className={`w-4 h-4 transition-colors ${
          mounted && count > 0 ? 'text-store-accent fill-store-accent' : 'text-store-text group-hover:text-store-accent'
        }`}
      />

      {mounted && count > 0 && (
        <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-mono font-bold text-store-ink bg-store-action rounded-none shadow-[0_0_10px_rgba(184,149,79,0.8)] border border-store-border">
          {count}
        </span>
      )}
    </button>
  );
}
