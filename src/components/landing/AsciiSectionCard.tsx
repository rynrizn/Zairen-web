import { useEffect, useRef } from 'react';
import { InfiniteSpiral } from '../ui/InfiniteSpiral';

interface Collection {
  nombre: string;
  slug: string;
}

const width = 162;
const height = 288;
const glyphs = Array.from('ザイレン01+/\\|·<>ZAIREN:.');
const masks = [
  (x: number, y: number) => Math.sin(y * .46 + 3 * Math.cos(x * .27)),
  (x: number, y: number) => Math.cos(Math.hypot(x, y) * .69),
  (x: number, y: number) => Math.cos(.24 * y + 5 * Math.sin(1.4 * x)),
  (x: number, y: number) => Math.cos((Math.abs(x) + Math.abs(y)) * .7),
];

function pattern(slug: string) {
  let seed = 0;
  for (const char of slug) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const mask = masks[(seed >>> 3) % masks.length];
  const phase = seed % 13;
  return Array.from({ length: 22 * 32 }, (_, index) => {
    const col = index % 22;
    const row = Math.floor(index / 22);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return {
      x: col * 7 + 7, y: row * 9 + 5,
      glyph: glyphs[seed % glyphs.length],
      alpha: .045 + .93 * ((1 + mask(col - 11, row - 16 + phase)) / 2) ** 2,
    };
  });
}

export function AsciiSectionCard({ section, duplicate }: { section: Collection; duplicate: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    const brush = surface?.getContext('2d');
    if (!surface || !brush || !surface.parentElement) return;
    const link = surface.parentElement;
    const context = brush;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    surface.width = width * ratio;
    surface.height = height * ratio;
    const base = document.createElement('canvas');
    base.width = surface.width;
    base.height = surface.height;
    const ink = base.getContext('2d');
    if (!ink) return;
    const colors = getComputedStyle(link);
    const paper = colors.getPropertyValue('--color-store-paper');
    const gold = colors.getPropertyValue('--color-store-action');
    const cells = pattern(section.slug);
    for (const layer of [ink, context]) {
      layer.scale(ratio, ratio);
      layer.font = 'bold 9px monospace';
      layer.textAlign = 'center';
      layer.textBaseline = 'middle';
      layer.fillStyle = paper;
    }
    for (const cell of cells) {
      ink.globalAlpha = cell.alpha;
      ink.fillText(cell.glyph, cell.x, cell.y);
    }

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let point: { x: number; y: number; start: number } | null = null;
    function paint(time: number) {
      frame = 0;
      context.clearRect(0, 0, width, height);
      context.drawImage(base, 0, 0, width, height);
      if (!point || reduced.matches || !visible) return;
      const phase = (time - point.start) / 160;
      for (const cell of cells) {
        const distance = Math.hypot(cell.x - point.x, cell.y - point.y);
        if (distance > 52) continue;
        const wave = Math.sin(distance / 6 - phase);
        context.fillStyle = distance < 14 && wave > 0 ? gold : paper;
        context.globalAlpha = Math.max(0, (1 - distance / 52) * (.7 + .3 * wave));
        context.fillText(wave > .65 ? '+' : cell.glyph, cell.x, cell.y);
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(paint);
    }
    function track(event: PointerEvent) {
      if (!visible || reduced.matches) return;
      const rect = link.getBoundingClientRect();
      point = {
        x: (event.clientX - rect.left) * width / rect.width,
        y: (event.clientY - rect.top) * height / rect.height,
        start: point?.start ?? performance.now(),
      };
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function stop() {
      point = null;
      cancelAnimationFrame(frame);
      frame = 0;
      if (visible) paint(0);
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
    reduced.addEventListener('change', stop, { signal });
    return () => {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [section.slug]);

  return (
    <a className="ascii-card" href={'/catalogo?coleccion=' + encodeURIComponent(section.slug) + '#catalogo'}
      aria-label={section.nombre} tabIndex={duplicate ? -1 : undefined} draggable={false}>
      <canvas ref={canvas} aria-hidden="true" width={width} height={height} />
      <span>{section.nombre}</span>
    </a>
  );
}

export function CollectionSpiral({ sections }: { sections: Collection[] }) {
  return <InfiniteSpiral items={sections} renderItem={(section, duplicate) =>
    <AsciiSectionCard section={section} duplicate={duplicate} />} />;
}
