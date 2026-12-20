import { useEffect, useRef, useState, type CSSProperties } from 'react';

export interface LandingSection {
  title: string;
  detail: string;
  href: string;
}

export function LandingSpiral({ sections }: { sections: LandingSection[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [inView, setInView] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setActive(true);
    if (!root.current || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={root}
      className="lab-spiral"
      data-motion={active && !paused ? 'on' : 'off'}
      data-outside-view={!inView || undefined}
      style={{ '--spiral-duration': `${sections.length * 2.7}s` } as CSSProperties}
    >
      <div className="lab-spiral-controls">
        <button type="button" aria-controls="lab-section-links" hidden={!active} onClick={() => setPaused(!paused)}>
          {paused ? 'Reanudar movimiento' : 'Pausar movimiento'}
        </button>
      </div>
      <nav id="lab-section-links" className="lab-spiral-track" aria-label="Secciones de Zairen Lab">
        {sections.map(({ title, detail, href }, index) => (
          <a
            href={href}
            className="lab-spiral-link"
            style={{ '--spiral-delay': `${index * -2.7 - 1.35}s` } as CSSProperties}
            key={href}
          >
            <span><strong>{title}</strong><small>{detail}</small></span>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M4 16 16 4M7 4h9v9" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </a>
        ))}
      </nav>
    </div>
  );
}
