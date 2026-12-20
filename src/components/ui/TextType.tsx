import { useEffect, useRef, useState } from 'react';

interface Props {
  text: string;
  startOnVisible?: boolean;
  loop?: boolean;
  delay?: number;
  interval?: number;
}

export function TextType({ text, startOnVisible = true, loop = false, delay = 0, interval = 42 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [length, setLength] = useState<number | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number;
    let observer: IntersectionObserver | undefined;

    function type(index: number) {
      setLength(index);
      if (index < text.length) {
        timer = window.setTimeout(() => type(index + 1), interval);
      } else if (loop) {
        timer = window.setTimeout(() => type(0), 1800);
      }
    }

    function start() {
      observer?.disconnect();
      setLength(0);
      timer = window.setTimeout(() => type(1), delay);
    }

    function finish() {
      observer?.disconnect();
      window.clearTimeout(timer);
      setLength(text.length);
    }

    if (media.matches || !text || !('IntersectionObserver' in window)) {
      finish();
      return;
    }
    if (startOnVisible) {
      observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) start();
      });
      observer.observe(element);
    } else {
      start();
    }

    media.addEventListener('change', finish);
    return () => {
      observer?.disconnect();
      window.clearTimeout(timer);
      media.removeEventListener('change', finish);
    };
  }, [text, startOnVisible, loop, interval, delay]);

  // El sufijo ocupa su ancho final desde el primer fotograma, incluso al saltar de línea.
  const end = length ?? text.length;
  return (
    <span ref={ref} className="text-type" data-ready={length !== null}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, end)}{end < text.length && (
        <span className="text-type-pending">{text.slice(end)}</span>
      )}</span>
    </span>
  );
}
