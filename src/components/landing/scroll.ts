function mountLanding() {
  const root = document.querySelector<HTMLElement>('.lab-landing');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const picture = root.querySelector<HTMLElement>('.lab-image');
  const story = root.querySelector<HTMLElement>('.lab-words');
  const words = root.querySelectorAll<HTMLElement>('.lab-words span');
  const counter = root.querySelector<HTMLElement>('[data-count]');
  let frame = 0;
  let countFrame = 0;
  function paint() {
    frame = 0;
    if (picture) picture.style.translate = '0 ' + Math.min(scrollY * .04, 28) + 'px';
    if (!story) return;
    const rect = story.getBoundingClientRect();
    const progress = (innerHeight * .85 - rect.top) / (rect.height + innerHeight * .26);
    words.forEach((word, index) => word.classList.toggle('pending', index >= progress * words.length));
  }
  function scroll() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || !counter) return;
    observer.disconnect();
    const start = performance.now();
    const value = Number(counter.dataset.count);
    function count(now: number) {
      const progress = Math.min(1, (now - start) / 700);
      if (counter) counter.textContent = String(Math.round(progress * value));
      if (progress < 1) countFrame = requestAnimationFrame(count);
    }
    countFrame = requestAnimationFrame(count);
  });
  if (counter) observer.observe(counter);
  paint();
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('resize', scroll);
  document.addEventListener('astro:before-swap', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(countFrame);
    window.removeEventListener('scroll', scroll);
    window.removeEventListener('resize', scroll);
  }, { once: true });
}

document.addEventListener('astro:page-load', mountLanding);
