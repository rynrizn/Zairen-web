import { useEffect, useRef, useState } from 'react';

export function TextType({ text, startOnVisible = true, loop = false }: {
  text: string; startOnVisible?: boolean; loop?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [length, setLength] = useState(text.length);
  useEffect(() => {
    if (!ref.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: number;
    function type(index = 0) {
      setLength(index);
      if (index < text.length) timer = window.setTimeout(() => type(index + 1), 42);
      else if (loop) timer = window.setTimeout(() => type(), 1800);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer.disconnect(); type(); }
    });
    if (startOnVisible) observer.observe(ref.current);
    else type();
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [text, startOnVisible, loop]);
  return <span ref={ref}><span className="sr-only">{text}</span>
    <span aria-hidden="true">{text.slice(0, length)}{length < text.length && '▏'}</span>
  </span>;
}
