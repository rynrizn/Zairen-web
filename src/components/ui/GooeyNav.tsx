import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useSpring, useTransform } from 'motion/react';
import '../../styles/store-nav.css';

function Segment({ separated }: { separated: boolean }) {
  const reduced = useReducedMotion();
  const gap = useSpring(0, { stiffness: 360, damping: 32 });
  useEffect(() => {
    const target = separated ? 16 : 0;
    if (reduced) gap.jump(target);
    else gap.set(target);
  }, [gap, reduced, separated]);
  const path = useTransform(gap, value => {
    const waist = Math.min(18, value * 1.25);
    return 'M0 0 Q8 ' + waist + ' 16 0 V36 Q8 ' + (36 - waist) + ' 0 36 Z';
  });
  return <svg className="lab-neck" width="16" height="36" aria-hidden="true">
    <motion.path d={path} fill="currentColor" />
  </svg>;
}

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
      {links.map(({ path, label }, index) => (
        <a
          key={path}
          href={path}
          data-path={path}
          aria-current={currentPath === path ? 'page' : undefined}
          onPointerEnter={() => setHovered(path)}
          onFocus={() => setFocused(path)}
          onBlur={() => setFocused(null)}
        >
          {index > 0 && <Segment separated={active === path || active === links[index - 1].path} />}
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
