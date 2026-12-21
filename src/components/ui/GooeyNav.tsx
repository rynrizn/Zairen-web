import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { cn } from '../../lib/utils';
import '../../styles/store-nav.css';

const SPRING = { type: 'spring', stiffness: 200, damping: 28, mass: 1 } as const;
const NECK_BREAK = .72;
const NECK_H = 100;
const links = [
  { href: '/', label: 'Inicio' },
  { href: '/#colecciones', label: 'Colecciones' },
  { href: '/#preguntas', label: 'FAQ' },
  { href: '/catalogo', label: 'Catálogo' },
];

// two concave curves pinching toward the middle, drawn in the gap the tiles leave
function neckPath(gap: number, span: number) {
  // a NaN or negative span would otherwise emit a path full of NaN coordinates
  if (!Number.isFinite(gap) || !Number.isFinite(span) || gap <= 0 || span <= 0) {
    return "";
  }
  const waist = NECK_H * (1 - gap / (span * NECK_BREAK));
  if (waist <= 0) return "";
  const start = span - gap;
  const mid = start + gap / 2;
  return `M${start} 0 Q${mid} ${NECK_H - waist} ${span} 0 L${span} ${NECK_H} Q${mid} ${waist} ${start} ${NECK_H} Z`;
}

type SegmentProps = {
  gap: number;
  span: number;
  hasSeam: boolean;
  leftFill: string;
  rightFill: string;
  reduced: boolean;
  radii: Record<string, number>;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

function Segment({
  gap,
  span,
  hasSeam,
  leftFill,
  rightFill,
  reduced,
  radii,
  className,
  style,
  children,
}: SegmentProps) {
  const marginLeft = useSpring(gap, SPRING);
  const gradientId = `gooey-neck-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    if (reduced) marginLeft.jump(gap);
    else marginLeft.set(gap);
  }, [gap, marginLeft, reduced]);

  const d = useTransform(marginLeft, (g) => neckPath(g, span));

  return (
    <motion.li
      data-slot="gooey-nav-segment"
      className={cn("relative", className)}
      style={{ ...style, marginLeft }}
      initial={false}
      animate={radii}
      transition={reduced ? { duration: 0 } : SPRING}
    >
      {hasSeam && (
        <svg
          aria-hidden
          width={span}
          viewBox={`0 0 ${span} ${NECK_H}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute top-0 right-full h-full"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="1">
              <stop offset="0" stopColor={leftFill} />
              <stop offset="1" stopColor={rightFill} />
            </linearGradient>
          </defs>
          <motion.path d={d} fill={`url(#${gradientId})`} />
        </svg>
      )}
      {children}
    </motion.li>
  );
}

export function GooeyNav({ currentPath }: { currentPath: string }) {
  const reduced = useReducedMotion() ?? false;
  const [section, setSection] = useState('');
  const [preview, setPreview] = useState<number | null>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const media = matchMedia('(max-width: 760px)');
    const anchors = ['colecciones', 'preguntas']
      .map(id => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null);
    const syncSection = () => {
      const marker = Math.max(window.innerHeight * .44, 150);
      const reached = anchors.filter(node => node.getBoundingClientRect().top <= marker);
      const current = reached.at(-1);
      setSection(current ? '#' + current.id : '');
    };
    const resize = () => {
      setCompact(media.matches);
      syncSection();
    };
    const update = () => {
      setPreview(null);
      syncSection();
    };
    if (anchors.length) window.addEventListener('scroll', syncSection, { passive: true });
    window.addEventListener('resize', resize);
    resize();
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    document.addEventListener('astro:page-load', update);
    return () => {
      window.removeEventListener('scroll', syncSection);
      window.removeEventListener('resize', resize);
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
      document.removeEventListener('astro:page-load', update);
    };
  }, []);

  const route = currentPath.startsWith('/producto/') ? '/catalogo' : currentPath;
  const anchor = links.findIndex(link => link.href === route + section);
  const current = anchor >= 0 ? anchor : links.findIndex(link => link.href === route);
  const active = preview ?? current;
  const span = compact ? 10 : 20;
  const corner = compact ? 10 : 13;
  const open = (seam: number) => seam === 0 || seam === links.length || seam === active || seam === active + 1;
  const fill = (i: number) => i === active ? 'var(--color-store-action)' : 'var(--nav-tile)';

  return (
    <nav aria-label="Navegación principal" className="store-nav" onPointerLeave={() => setPreview(null)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPreview(null); }}>
      <ul className="flex items-center">
        {links.map(({ href, label }, i) => (
          <Segment key={href} gap={i === 0 ? 0 : open(i) ? span : -1} span={span}
            hasSeam={i > 0} leftFill={fill(i - 1)} rightFill={fill(i)} reduced={reduced}
            radii={{
              borderTopLeftRadius: open(i) ? corner : 0,
              borderBottomLeftRadius: open(i) ? corner : 0,
              borderTopRightRadius: open(i + 1) ? corner : 0,
              borderBottomRightRadius: open(i + 1) ? corner : 0,
            }}
            style={{ backgroundColor: fill(i) }}>
            <a href={href} data-active={i === active} aria-current={i === current ? (href.includes('#') ? 'location' : 'page') : undefined}
              onPointerEnter={event => { if (event.pointerType === 'mouse') setPreview(i); }}
              onFocus={() => setPreview(i)}
              onClick={() => { setSection(new URL(href, location.origin).hash); setPreview(null); }}>
              {label}
            </a>
          </Segment>
        ))}
      </ul>
    </nav>
  );
}
