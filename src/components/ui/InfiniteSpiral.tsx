import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  items: ReactNode[];
  animationMode?: 'auto' | 'scroll' | 'drag' | 'all';
  cardsPerTurn?: number;
  speed?: number;
}

export function InfiniteSpiral({ items, animationMode = 'auto', cardsPerTurn = 7, speed = .55 }: Props) {
  const root = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = root.current;
    if (!list || !items.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = Array.from(list.children) as HTMLElement[];
    let offset = 0;
    let frame = 0;
    let previous = 0;
    let dragY: number | undefined;
    const enabled = (mode: string) => animationMode === mode || animationMode === 'all';
    function paint() {
      const count = cards.length;
      const radius = Math.min(170, list!.clientWidth / 3);
      cards.forEach((card, index) => {
        const step = ((index + offset) % count + count) % count - count / 2;
        const angle = step * 2 * Math.PI / cardsPerTurn;
        card.style.transform = 'translate3d(' + Math.sin(angle) * radius + 'px,' +
          step * 60 + 'px,' + Math.cos(angle) * radius + 'px)';
      });
    }
    function tick(time: number) {
      if (previous && dragY === undefined && !list!.matches(':hover, :focus-within')) {
        offset += Math.min(50, time - previous) * speed / 1000;
        paint();
      }
      previous = time;
      frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (entry.isIntersecting && enabled('auto')) frame = requestAnimationFrame(tick);
    });
    const events = new AbortController();
    const signal = events.signal;
    if (enabled('scroll')) window.addEventListener('scroll', () => {
      offset = window.scrollY / 160;
      paint();
    }, { passive: true, signal });
    if (enabled('drag')) {
      list.addEventListener('pointerdown', event => {
        dragY = event.clientY;
        list.setPointerCapture(event.pointerId);
      }, { signal });
      list.addEventListener('pointermove', event => {
        if (dragY === undefined) return;
        offset += (event.clientY - dragY) / 60;
        dragY = event.clientY;
        paint();
      }, { signal });
      list.addEventListener('lostpointercapture', () => { dragY = undefined; }, { signal });
    }
    list.style.transformStyle = 'preserve-3d';
    cards.forEach(card => { card.style.position = 'absolute'; });
    paint();
    observer.observe(list);
    return () => {
      observer.disconnect();
      events.abort();
      cancelAnimationFrame(frame);
      cards.forEach(card => { card.style.transform = ''; card.style.position = ''; });
    };
  }, [items, animationMode, speed, cardsPerTurn]);
  return <ul ref={root} className="relative grid min-h-96 place-items-center [perspective:1000px]">
    {items.map((item, index) => <li key={index}>{item}</li>)}
  </ul>;
}
