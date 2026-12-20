import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import '../../styles/spiral.css';

interface Props<T> {
  items: T[];
  renderItem: (item: T, duplicate: boolean, paused: boolean) => ReactNode;
  animationMode?: 'auto' | 'scroll' | 'drag' | 'all';
  cardsPerTurn?: number;
  speed?: number;
}

const wrap = (value: number, length: number) => ((value % length) + length) % length;

export function InfiniteSpiral<T extends { slug: string }>({
  items, renderItem, animationMode = 'all', cardsPerTurn = 7, speed = .34,
}: Props<T>) {
  const root = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  const [animated, setAnimated] = useState(false);
  const move = useRef<(step: number) => void>(() => {});
  const position = useRef(0);
  const turn = Math.max(3, Math.round(cardsPerTurn));
  const count = items.length;
  // Close the loop at a multiple of the collection count, including the faded edges.
  const copies = animated && count ? Math.ceil((turn + 3) / count) : 1;
  const drag = animationMode === 'all' || animationMode === 'drag';
  const auto = animationMode === 'all' || animationMode === 'auto';

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAnimated(!media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const list = root.current;
    if (!list || !animated || !count) return;
    const cards = Array.from(list.children) as HTMLElement[];
    const events = new AbortController();
    const { signal } = events;
    let visible = false;
    let hovered = false;
    let keyboard = false;
    let pointer: { id: number; startX: number; startY: number; start: number } | null = null;
    let moved = false;
    let frame = 0;
    let last = 0;
    let target = position.current;
    let lastScroll = window.scrollY;
    let width = list.clientWidth;
    let height = list.clientHeight;

    function paint() {
      const fit = Math.min(1, width / 490, height / 560);
      const radius = Math.min(340, width * .36);
      const half = cards.length / 2;
      const limit = Math.min(half, (height / fit + 260) / 144);
      cards.forEach((card, index) => {
        const offset = wrap(index - position.current + half, cards.length) - half;
        const angle = offset * 2 * Math.PI / turn;
        const depth = (Math.cos(angle) + 1) / 2;
        const x = Math.sin(angle) * radius;
        const y = offset * 72 * fit;
        const scale = fit * (.66 + .42 * depth);
        const fade = Math.min(1, Math.max(0, (limit - Math.abs(offset)) / 1.4));
        const opacity = fade * Math.min(1, .19 + 1.18 * depth);
        card.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0) scale(${scale})`;
        card.style.zIndex = String(Math.round(depth * 1000));
        card.style.opacity = String(opacity);
        card.style.pointerEvents = opacity > .28 ? 'auto' : 'none';
      });
    }

    function schedule() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function tick(now: number) {
      frame = 0;
      const dt = last ? Math.min(.05, (now - last) / 1000) : .016;
      last = now;
      const spinning = auto && !paused && !hovered && !pointer && !keyboard;
      if (spinning) target += dt * speed;
      const distance = target - position.current;
      position.current += distance * (1 - Math.exp(-dt * (pointer ? 24 : 10)));
      if (Math.abs(distance) < .001) position.current = target;
      paint();
      if (spinning || target !== position.current) schedule();
    }
    move.current = step => {
      target = Math.round(target) + step;
      schedule();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lastScroll = window.scrollY;
      if (visible) schedule();
      else { cancelAnimationFrame(frame); frame = 0; }
    });
    observer.observe(list);
    const resize = new ResizeObserver(() => {
      width = list.clientWidth;
      height = list.clientHeight;
      paint();
    });
    resize.observe(list);
    document.addEventListener('visibilitychange', schedule, { signal });
    if (animationMode === 'scroll' || animationMode === 'all') {
      window.addEventListener('scroll', () => {
        const delta = window.scrollY - lastScroll;
        lastScroll = window.scrollY;
        if (!visible || paused || keyboard || pointer || hovered) return;
        target += Math.max(-1, Math.min(1, delta / 320));
        schedule();
      }, { passive: true, signal });
    }
    list.addEventListener('pointerover', event => {
      if (event.pointerType === 'mouse') hovered = !!(event.target as Element).closest('a');
    }, { signal });
    list.addEventListener('pointerout', event => {
      if (event.pointerType === 'mouse' && !(event.relatedTarget as Element | null)?.closest?.('a')) {
        hovered = false;
        schedule();
      }
    }, { signal });
    list.addEventListener('focusin', event => {
      const link = event.target as HTMLElement;
      if (!link.matches(':focus-visible')) return;
      keyboard = true;
      const index = cards.indexOf(link.closest('li')!);
      target = position.current = index;
      paint();
    }, { signal });
    list.addEventListener('focusout', () => { keyboard = false; schedule(); }, { signal });

    if (drag) {
      list.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary) return;
        moved = false;
        target = position.current;
        pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, start: target };
      }, { signal });
      window.addEventListener('pointermove', event => {
        if (!pointer || event.pointerId !== pointer.id) return;
        const dx = event.clientX - pointer.startX;
        const dy = event.clientY - pointer.startY;
        const delta = event.pointerType === 'mouse' && Math.abs(dy) > Math.abs(dx) ? dy : dx;
        if (!moved && Math.abs(delta) < 7) return;
        if (!moved) list.setPointerCapture(event.pointerId);
        moved = true;
        target = pointer.start - delta / Math.min(145, width / 3);
        schedule();
      }, { signal });
      const release = (event: PointerEvent) => {
        if (event.pointerId !== pointer?.id) return;
        pointer = null;
        if (moved) target = Math.round(target);
        schedule();
      };
      window.addEventListener('pointerup', release, { signal });
      window.addEventListener('pointercancel', release, { signal });
      list.addEventListener('click', event => {
        if (moved && event.detail) { event.preventDefault(); event.stopPropagation(); }
        moved = false;
      }, { capture: true, signal });
    }
    paint();
    return () => {
      events.abort();
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      cards.forEach(card => card.removeAttribute('style'));
    };
  }, [animated, animationMode, auto, count, drag, paused, speed, turn]);

  if (!count) return null;
  return (
    <div className="spiral" data-animated={animated}>
      <ul className="spiral-track" ref={root} aria-label="Colecciones" data-drag={drag}>
        {Array.from({ length: copies }, (_, copy) => items.map(item => (
          <li key={item.slug + '-' + copy} aria-hidden={copy > 0 || undefined}>
            {renderItem(item, copy > 0, paused)}
          </li>
        )))}
      </ul>
      {animated && <div className="spiral-controls">
        <button type="button" onClick={() => move.current(-1)} aria-label="Colección anterior"><ArrowLeft /></button>
        {auto && <button type="button" onClick={() => setPaused(!paused)}
          aria-label={paused ? 'Reanudar giro' : 'Pausar giro'}>{paused ? <Play /> : <Pause />}</button>}
        <button type="button" onClick={() => move.current(1)} aria-label="Colección siguiente"><ArrowRight /></button>
      </div>}
    </div>
  );
}
