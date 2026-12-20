import { useEffect, useRef, useState, type CSSProperties } from 'react';

function TitleLine({ text, offset = 0 }: { text: string; offset?: number }) {
  let position = offset;

  return text.split(' ').map((word, index) => (
    <span className="editorial-word" key={`${index}-${word}`}>
      {index > 0 && ' '}
      {Array.from(word, (letter, letterIndex) => (
        <span
          className="editorial-letter"
          style={{ '--letter-delay': `${position++ * 23}ms` } as CSSProperties}
          key={letterIndex}
        >
          {letter}
        </span>
      ))}
    </span>
  ));
}

export function EditorialTitle({ first, second }: { first: string; second: string }) {
  return (
    <h1 id="landing-title" aria-label={`${first} ${second}`}>
      <span aria-hidden="true"><TitleLine text={first} /></span>
      <em aria-hidden="true"><TitleLine text={second} offset={5} /></em>
    </h1>
  );
}

export function EditorialPhrase({ id, text }: { id: string; text: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!line.current || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setEntered(true);
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(line.current);
    return () => observer.disconnect();
  }, []);

  return (
    <p id={id} className="editorial-phrase" data-entered={entered || undefined} ref={line}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split(' ').map((word, index) => (
          <span
            key={index}
            className="editorial-phrase-word"
            style={{ '--word-delay': `${index * 63}ms` } as CSSProperties}
          >
            {word}{' '}
          </span>
        ))}
      </span>
    </p>
  );
}
