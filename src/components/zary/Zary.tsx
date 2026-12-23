import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { reactWithZary, zaryEvent } from '../../stores/zary';
import { clamp, landingPoint, type Point, type Sample } from './physics';
import './zary.css';

type Pose = 'idle' | 'hover' | 'grab' | 'drag' | 'throw' | 'land' | 'celebrate' | 'special';
interface Gesture {
  id: number;
  origin: Point;
  start: Sample;
  history: Sample[];
  moved: boolean;
}
const sample = (e: PointerEvent): Sample => ({ x: e.clientX, y: e.clientY, time: e.timeStamp });

export function Zary() {
  const [pose, setPose] = useState<Pose>('idle');
  const reduced = useReducedMotion();
  const [ink, setInk] = useState(false);

  useEffect(() => {
    const sync = () => setInk(document.documentElement.classList.contains('light'));
    sync();
    window.addEventListener('zairen-theme-change', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      window.removeEventListener('zairen-theme-change', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  const button = useRef<HTMLButtonElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const timer = useRef(0);
  const lastTap = useRef(-Infinity);
  const docked = useRef<boolean | null>(null);
  const bounds = useRef({ x: 0, y: 0 });
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  function show(next: Pose, duration = 0) {
    clearTimeout(timer.current);
    setPose(next);
    if (duration) timer.current = window.setTimeout(() => setPose('idle'), duration);
  }

  function settle(target: Point) {
    docked.current = false;
    if (reduced) {
      x.set(target.x);
      y.set(target.y);
      show('land', 300);
      return;
    }
    show('throw');
    const spring = { type: 'spring', stiffness: 190, damping: 21 } as const;
    const horizontal = animate(x, target.x, spring);
    const vertical = animate(y, target.y, spring);
    Promise.all([horizontal, vertical]).then(() => {
      if (button.current && !gesture.current && !x.isAnimating() && !y.isAnimating()) show('land', 460);
    });
  }

  useEffect(() => {
    const node = button.current;
    if (!node) return;
    docked.current ??= Boolean(document.getElementById('catalogo-search-input'));
    const header = document.querySelector('.navbar-header');
    const resize = () => {
      if (header) node.style.top = Math.ceil(header.getBoundingClientRect().bottom + 12) + 'px';
      const style = getComputedStyle(node);
      const max = {
        x: Math.max(0, document.documentElement.clientWidth - node.offsetWidth - 2 * parseFloat(style.left)),
        y: Math.max(0, window.innerHeight - node.offsetHeight - parseFloat(style.top) - parseFloat(style.marginBottom)),
      };
      x.stop();
      y.stop();
      const current = bounds.current;
      const next = landingPoint({
        x: current.x ? max.x * x.get() / current.x : 0,
        y: current.y ? max.y * y.get() / current.y : max.y,
      }, [], max);
      // En la tienda, reservar el hueco entre el logo y los controles hasta
      // que la persona decida mover a Zary. Las fichas quedan libres al hacer scroll.
      const logo = header?.querySelector('.store-logo')?.getBoundingClientRect();
      const neighbor = header?.querySelector(matchMedia('(max-width: 760px)').matches
        ? '.store-actions' : '.store-nav')?.getBoundingClientRect();
      if (docked.current && logo && neighbor && neighbor.left - logo.right >= node.offsetWidth + 8) {
        next.x = (logo.right + neighbor.left - node.offsetWidth) / 2 - parseFloat(style.left);
        next.y = logo.top + (logo.height - node.offsetHeight) / 2 - parseFloat(style.top);
      }
      bounds.current = max;
      x.set(next.x);
      y.set(next.y);
      node.style.visibility = 'visible';
      if (!gesture.current) show('idle');
    };
    resize();
    const observerSize = new ResizeObserver(resize);
    if (header) observerSize.observe(header);
    window.addEventListener('resize', resize);
    const unsubscribe = zaryEvent.listen(event => {
      if (event && !gesture.current && !x.isAnimating() && !y.isAnimating()) {
        show(event.type === 'success' ? 'celebrate' : 'hover', 1300);
      }
    });
    const section = document.getElementById('colecciones');
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        reactWithZary('collections');
      }
    });
    if (section) observer.observe(section);
    return () => {
      window.removeEventListener('resize', resize);
      observer.disconnect();
      observerSize.disconnect();
      unsubscribe();
      clearTimeout(timer.current);
      x.stop();
      y.stop();
    };
  }, [x, y, reduced]);

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || gesture.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    x.stop();
    y.stop();
    const start = sample(e);
    gesture.current = {
      id: e.pointerId, origin: { x: x.get(), y: y.get() }, start, history: [start], moved: false,
    };
    show('grab');
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.start.x;
    const dy = e.clientY - drag.start.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      docked.current = false;
      drag.moved = true;
      show('drag');
    }
    drag.history = drag.history.filter(p => e.timeStamp - p.time <= 100);
    drag.history.push(sample(e));
    x.set(clamp(drag.origin.x + dx, bounds.current.x));
    y.set(clamp(drag.origin.y + dy, bounds.current.y));
  }

  function release(e: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== e.pointerId) return;
    gesture.current = null;
    if (drag.moved || e.type !== 'pointerup' || e.timeStamp - drag.start.time > 400) {
      drag.history.push(sample(e));
      settle(landingPoint({ x: x.get(), y: y.get() }, reduced || e.type !== 'pointerup' ? [] : drag.history, bounds.current));
    } else {
      const double = e.timeStamp - lastTap.current < 350;
      lastTap.current = double ? -Infinity : e.timeStamp;
      show(double ? 'special' : 'celebrate', 1300);
    }
  }

  function nextCorner() {
    const max = bounds.current;
    const corners = [{ x: 0, y: 0 }, { x: max.x, y: 0 }, max, { x: 0, y: max.y }];
    const index = (x.get() > max.x / 2 ? (y.get() > max.y / 2 ? 2 : 1) : (y.get() > max.y / 2 ? 3 : 0));
    settle(corners[(index + 1) % 4]);
  }

  const sprite = reduced || pose === 'idle' ? 'neutro'
    : pose === 'special' || pose === 'land' ? 'bienvenida'
    : pose === 'hover' || pose === 'grab' || pose === 'celebrate' ? 'orienta' : 'reposo';
  return (
    <motion.button ref={button} type="button" className="zary" style={{ x, y }}
      aria-label="Zary · Enter o espacio para cambiar de esquina" data-pose={pose}
      onPointerDown={start} onPointerMove={move} onPointerUp={release}
      onPointerCancel={release} onLostPointerCapture={release}
      onPointerEnter={e => { if (e.pointerType === 'mouse' && pose === 'idle') show('hover', 1300); }}
      onPointerLeave={() => { if (pose === 'hover') show('idle'); }}
      onClick={e => { if (!e.detail && !gesture.current) nextCorner(); }}
      onContextMenu={e => e.preventDefault()}>
      <img src={'/brand/zary/' + sprite + '.svg' + (ink ? '#ink' : '')} alt="" draggable={false} width="52" height="52" />
    </motion.button>
  );
}
