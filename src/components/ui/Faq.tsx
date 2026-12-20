import { useEffect } from 'react';

interface Question {
  id: string;
  title: string;
  answer: string;
  link?: { href: string; label: string };
}

export function Faq({ questions }: { questions: Question[] }) {
  useEffect(() => {
    function openLinkedQuestion() {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target instanceof HTMLDetailsElement && target.name === 'lab-faq') target.open = true;
    }

    openLinkedQuestion();
    window.addEventListener('hashchange', openLinkedQuestion);
    document.addEventListener('astro:page-load', openLinkedQuestion);
    return () => {
      window.removeEventListener('hashchange', openLinkedQuestion);
      document.removeEventListener('astro:page-load', openLinkedQuestion);
    };
  }, []);

  return (
    <div className="lab-faq-list">
      {questions.map(({ id, title, answer, link }) => (
        <details id={id} name="lab-faq" key={id}>
          <summary>
            <img src="/brand/zairen-isotipo-una-tinta-claro.svg" width="24" height="24" alt="" className="faq-symbol" />
            {title}
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M4 10h12" stroke="currentColor" strokeWidth="1.5" />
              <path className="lab-faq-plus" d="M10 4v12" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </summary>
          <p>{answer}{link && <> <a href={link.href}>{link.label}</a></>}</p>
        </details>
      ))}
    </div>
  );
}
