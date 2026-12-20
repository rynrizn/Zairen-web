import { useEffect, useRef } from 'react';

export function Shuffle({ text, delay = 0 }: { text: string; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let disposed = false;
    let revert: (() => void) | undefined;
    Promise.all([import('gsap'), import('gsap/SplitText')]).then(([{ gsap }, { SplitText }]) => {
      if (disposed) return;
      gsap.registerPlugin(SplitText);
      const split = SplitText.create(element, { type: 'chars', tag: 'span' });
      const tween = gsap.from(split.chars, {
        yPercent: 105, opacity: 0, duration: .5, ease: 'power3.out', delay,
        stagger: { each: .035, from: 'random' }, onComplete: () => split.revert(),
      });
      revert = () => { tween.kill(); split.revert(); };
    }).catch(() => { revert?.(); });
    return () => { disposed = true; revert?.(); };
  }, [text, delay]);
  return <span ref={ref} className="inline-block overflow-clip align-bottom">{text}</span>;
}
