import { useEffect, useRef, useState } from 'react';
import '../../styles/store-nav.css';

const links = [
  { path: '/', label: 'Inicio' },
  { path: '/catalogo', label: 'Catálogo' },
  { path: '/#preguntas', label: 'FAQ' },
];

export function GooeyNav({ currentPath }: { currentPath: string }) {
  const nav = useRef<HTMLElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const active = focused ?? hovered ?? currentPath;

  useEffect(() => {
    const link = nav.current?.querySelector<HTMLAnchorElement>('a:focus');
    if (link?.dataset.path) setFocused(link.dataset.path);
  }, []);

  useEffect(() => {
    if (!nav.current) return;
    const anchor = Array.from(nav.current.querySelectorAll('a')).find((link) => link.dataset.path === active);
    if (!anchor) {
      setIndicator(null);
      return;
    }

    const measure = () => setIndicator({ left: anchor.offsetLeft, width: anchor.offsetWidth });
    measure();
    if (!('ResizeObserver' in window)) return;
    const observer = new ResizeObserver(measure);
    observer.observe(nav.current);
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [active]);

  return (
    <nav ref={nav} aria-label="Navegación principal" className="store-nav" onPointerLeave={() => setHovered(null)}>
      {links.map(({ path, label }) => (
        <a
          key={path}
          href={path}
          data-path={path}
          aria-current={currentPath === path ? 'page' : undefined}
          onPointerEnter={() => setHovered(path)}
          onFocus={() => setFocused(path)}
          onBlur={() => setFocused(null)}
        >
          {label}
        </a>
      ))}
      <span
        aria-hidden="true"
        className="store-nav-indicator"
        data-visible={indicator ? 'true' : undefined}
        style={indicator ? { width: indicator.width, transform: `translateX(${indicator.left}px)` } : undefined}
      />
    </nav>
  );
}
