/**
 * Horní lišta [data-header]: při posunu dolů odjede, při posunu nahoru se vrátí (jen transform,
 * vzhled v Header.astro). S fokusem z klávesnice je vidět vždy (řeší CSS).
 * Jeden pasivní posluchač + requestAnimationFrame, rozvržení se při posunu nečte.
 * Omezený pohyb a bez JS: lišta stojí na místě.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
/** Menší posun lištu nepřepne (chvění prstu, dojezd). */
const DELTA = 6;
/** Přepnutí jazyka posune stránku samo, lišta u toho zůstane, jak je. */
const LANG_HOLD_MS = 250;

const head = document.querySelector<HTMLElement>('[data-header]');

if (head) {
  const height = head.offsetHeight;
  let last = window.scrollY;
  let frame = 0;
  let hold = 0;

  const tick = () => {
    frame = 0;
    const y = window.scrollY;
    if (reduce.matches || y < height) head.classList.remove('is-away');
    else if (performance.now() > hold) {
      if (Math.abs(y - last) < DELTA) return;
      head.classList.toggle('is-away', y > last);
    }
    last = y;
  };

  addEventListener('scroll', () => (frame ||= requestAnimationFrame(tick)), { passive: true });
  addEventListener('langchange', () => (hold = performance.now() + LANG_HOLD_MS));
  reduce.addEventListener('change', tick);
}

export {};
