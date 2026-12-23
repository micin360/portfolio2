/**
 * Odhalení obsahu při vstupu do viewportu ([data-reveal], odstavce .words).
 *
 * Skrývá se až po přidání třídy html.motion tady – bez JS nebo než skript
 * doběhne, je všechno vidět. Co je při spuštění už ve viewportu (nebo nad ním),
 * dostane .is-in hned, ve stejném snímku, takže nic neproblikne. Animuje se jen
 * opacity a clip-path (global.css), rozměry ani poloha se nemění.
 * prefers-reduced-motion: nic se neskrývá ani neanimuje.
 */
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

function init() {
  const els = [...document.querySelectorAll<HTMLElement>('[data-reveal], .words')];
  if (!els.length || reduce.matches || !('IntersectionObserver' in window)) return;

  const vh = window.innerHeight;
  const later: HTMLElement[] = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    // skrytý jazyk (display: none) počká, až se ukáže
    if (el.getClientRects().length && r.top < vh * 0.92) el.classList.add('is-in');
    else later.push(el);
  }
  root.classList.add('motion');

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        // odhalit i to, co uživatel přeskočil (kotva, klávesa End)
        if (e.isIntersecting || e.boundingClientRect.top < 0) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  later.forEach((el) => io.observe(el));

  // přepnutí na omezený pohyb za běhu: ukázat všechno
  reduce.addEventListener('change', () => {
    if (reduce.matches) {
      io.disconnect();
      els.forEach((el) => el.classList.add('is-in'));
      root.classList.remove('motion');
    }
  });
}

init();

export {};
