/**
 * Karta videa (#ukazka, [data-reel]) při průjezdu viewportem doroste ze zmenšené
 * (se zaoblenými rohy a okraji) na plnou velikost – na telefonu na plnou šířku obrazovky.
 *
 * Proč JS a ne CSS `animation-timeline: view()`: minifikátor při buildu sloučil
 * `animation` + `animation-timeline` do jedné zkratky `animation: … view()`, kterou
 * Chrome zahodí jako neplatnou – karta se tak nezvětšovala vůbec (PR #3).
 *
 * - Řídí to poloha stránky, funguje stejně s myší (Lenis) i s nativním dotykovým posunem.
 * - Jen `scale` (transform): rozvržení se nemění, žádný posun obsahu (CLS 0).
 * - Jeden pasivní posluchač posunu + requestAnimationFrame; při posunu se nečte
 *   rozvržení (jen scrollY). Poloha karty se měří při startu a při změně velikosti
 *   stránky (ResizeObserver, resize). Mimo okolí viewportu se nedělá nic.
 * - Bez JS, s prefers-reduced-motion nebo před spuštěním skriptu je karta v cílové
 *   (plné) velikosti.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 47.99rem)');

/** Počáteční měřítko: na telefonu (karta na plnou šířku) zůstane kolem ~7 % okraj. */
const startScale = () => (narrow.matches ? 0.86 : 0.84);
/** Délka průběhu v násobcích výšky viewportu: od vjezdu horní hrany zespodu do 25 % výšky. */
const RANGE = 0.75;

function init() {
  const card = document.querySelector<HTMLElement>('[data-reel]');
  if (!card || !('IntersectionObserver' in window)) return;

  let top = 0;
  let vh = 0;
  let s0 = startScale();
  let near = false;
  let frame = 0;
  let last = -1;
  let running = false;

  /** Poloha karty v dokumentu bez vlivu transformace (offsetTop) – jen při změně velikosti. */
  const measure = () => {
    let y = 0;
    for (let n: HTMLElement | null = card; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    top = y;
    vh = window.innerHeight;
    s0 = startScale();
  };

  const apply = () => {
    frame = 0;
    const p = Math.min(1, Math.max(0, (window.scrollY - (top - vh)) / (vh * RANGE)));
    const e = 1 - (1 - p) * (1 - p); // plynulý dojezd
    const s = s0 + (1 - s0) * e;
    if (Math.abs(s - last) < 0.0005) return;
    last = s;
    card.style.scale = s.toFixed(4);
  };

  const request = () => {
    if (near && !frame) frame = requestAnimationFrame(apply);
  };

  const remeasure = () => {
    measure();
    last = -1;
    if (!frame) frame = requestAnimationFrame(apply);
  };

  const io = new IntersectionObserver(
    ([entry]) => {
      near = entry.isIntersecting;
      // vrstva jen po dobu, kdy je karta poblíž (ne trvale)
      card.style.willChange = near ? 'transform' : '';
      remeasure();
    },
    { rootMargin: '25% 0px' },
  );
  const ro = new ResizeObserver(remeasure);

  const start = () => {
    if (running) return;
    running = true;
    measure();
    apply();
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    narrow.addEventListener('change', remeasure);
    io.observe(card);
    ro.observe(document.body);
  };

  const stop = () => {
    if (!running) return;
    running = false;
    removeEventListener('scroll', request);
    removeEventListener('resize', remeasure);
    narrow.removeEventListener('change', remeasure);
    io.disconnect();
    ro.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    card.style.scale = '';
    card.style.willChange = '';
  };

  if (!reduce.matches) start();
  reduce.addEventListener('change', () => (reduce.matches ? stop() : start()));
}

init();

export {};
