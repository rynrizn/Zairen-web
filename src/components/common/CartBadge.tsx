import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { $cart, getCartTotalItems, toggleDrawer } from '../../stores/cartStore';
import { ShoppingBag } from 'lucide-react';

export function CartBadge() {
  const [mounted, setMounted] = useState<boolean>(false);
  const items = useStore($cart);
  const totalItems = mounted ? getCartTotalItems(items) : 0;
  const [isBumping, setIsBumping] = useState<boolean>(false);
  const prevCount = useRef<number>(0);

  useEffect(() => {
    setMounted(true);
    const count = getCartTotalItems($cart.get());
    prevCount.current = count;
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (totalItems > prevCount.current) {
      setIsBumping(true);
      const timer = setTimeout(() => setIsBumping(false), 320);
      prevCount.current = totalItems;
      return () => clearTimeout(timer);
    }
    prevCount.current = totalItems;
  }, [totalItems, mounted]);

  return (
    <button
      type="button"
      onClick={() => toggleDrawer()}
      aria-label={`Abrir Carrito de Compras (${totalItems} artículos)`}
      title="Bolsa de compras"
      className={`relative flex items-center justify-center w-9 h-9 rounded-none bg-store-raised hover:bg-store-panel text-store-text hover:text-store-accent border border-store-border hover:border-store-edge transition-all cursor-pointer group active:scale-95 ${
        isBumping ? 'cart-bump border-store-edge shadow-[0_0_20px_rgba(184,149,79,0.6)]' : ''
      }`}
    >
      <ShoppingBag
        className={`w-4 h-4 transition-colors ${
          isBumping ? 'text-store-accent' : 'text-store-text group-hover:text-store-accent'
        }`}
      />

      {mounted && totalItems > 0 && (
        <span
          className={`absolute -top-1 -right-1 flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-mono font-bold text-store-ink bg-store-action rounded-none shadow-[0_0_12px_rgba(184,149,79,0.8)] border border-store-border transition-transform duration-200 ${
            isBumping ? 'scale-125' : 'scale-100'
          }`}
        >
          {totalItems}
        </span>
      )}
    </button>
  );
}
