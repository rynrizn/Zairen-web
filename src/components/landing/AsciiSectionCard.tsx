import { useEffect, useRef } from 'react';
import { InfiniteSpiral } from '../ui/InfiniteSpiral';

interface Collection {
  nombre: string;
  slug: string;
}

const width = 162;
const height = 288;
const glyphs = Array.from('ザイレン01+/\\|·<>ZAIREN:.');

function pattern(slug: string) {
  let seed = 0;
  for (const char of slug) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const tilt = seed % 7 - 3;
  const rotation = seed % 360;
  return Array.from({ length: 24 }, (_, index) => {
    const angle = rotation + index * 2.4;
    const radius = Math.sqrt(index) * 7;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return {
      x: width / 2 + Math.cos(angle) * radius * 1.16,
      y: 107 + Math.sin(angle) * radius + tilt * Math.cos(angle) * radius / 6,
      phase: seed % 23, glyph: glyphs[seed % glyphs.length],
      alpha: .87 - index * .023,
    };
  });
}

export function AsciiSectionCard({ section, duplicate, paused }: {
  section: Collection; duplicate: boolean; paused: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useRef(0);
  useEffect(() => {
    const surface = canvas.current;
    const link = surface?.parentElement;
    const brush = surface?.getContext('2d');
    if (!surface || !link || !brush) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    surface.width = width * ratio;
    surface.height = height * ratio;
    const colors = getComputedStyle(link);
    const paper = colors.getPropertyValue('--color-store-paper');
    const gold = colors.getPropertyValue('--color-store-action');
    const cells = pattern(section.slug);
    brush.scale(ratio, ratio);
    brush.font = '11px monospace';
    brush.textAlign = 'center';
    brush.textBaseline = 'middle';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let timer = 0;
    let point: { x: number; y: number } | null = null;

    const paint = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      const motion = !reduced.matches && !paused;
      if (motion) phase.current = now / 1100;
      const t = reduced.matches ? 0 : phase.current;
      brush.clearRect(0, 0, width, height);
      cells.forEach((cell, index) => {
        const distance = point ? Math.hypot(cell.x - point.x, cell.y - point.y) : Infinity;
        const wave = Math.max(0, 1 - distance / 80);
        const x = cell.x + 4 * Math.sin(t) + (1.8 + wave * 3) * Math.cos(cell.phase + t);
        const y = cell.y + 5 * Math.cos(t * .74) + 2 * Math.sin(cell.phase + t * 1.5);
        brush.fillStyle = index === 0 || distance < 12 ? gold : paper;
        brush.globalAlpha = Math.min(1, cell.alpha + .12 * Math.sin(t + cell.phase) + wave);
        brush.fillText(wave > .55 && Math.sin(t * 4 + cell.phase) > .6 ? '+' : cell.glyph, x, y);
      });
      if (!motion) return;
      if (point) frame = requestAnimationFrame(paint);
      else timer = window.setTimeout(schedule, 85);
    };
    function schedule() {
      clearTimeout(timer);
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(paint);
    }
    function track(event: PointerEvent) {
      if (!visible || paused || reduced.matches) return;
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      point = {
        x: (event.clientX - rect.left) * width / rect.width,
        y: (event.clientY - rect.top) * height / rect.height,
      };
      schedule();
    }
    function stop() {
      point = null;
      cancelAnimationFrame(frame);
      frame = 0;
      schedule();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      stop();
    });
    observer.observe(surface);
    const events = new AbortController();
    const { signal } = events;
    link.addEventListener('pointermove', track, { signal });
    link.addEventListener('pointerdown', track, { signal });
    link.addEventListener('pointerleave', stop, { signal });
    link.addEventListener('pointercancel', stop, { signal });
    link.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') stop(); }, { signal });
    document.addEventListener('visibilitychange', stop, { signal });
    reduced.addEventListener('change', stop, { signal });
    return () => {
      events.abort();
      observer.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [section.slug, paused]);

  return (
    <a className="ascii-card" href={'/catalogo?coleccion=' + encodeURIComponent(section.slug) + '#catalogo'}
      aria-label={section.nombre} tabIndex={duplicate ? -1 : undefined} draggable={false}>
      <canvas ref={canvas} aria-hidden="true" width={width} height={height} />
      <span>{section.nombre}</span>
    </a>
  );
}

export function CollectionSpiral({ sections }: { sections: Collection[] }) {
  return <InfiniteSpiral items={sections} renderItem={(section, duplicate, paused) =>
    <AsciiSectionCard section={section} duplicate={duplicate} paused={paused} />} />;
}
