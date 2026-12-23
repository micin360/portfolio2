/**
 * Efekty řízené polohou stránky (úvodní stránka) – jeden pasivní posluchač posunu
 * + requestAnimationFrame pro všechny:
 *
 * 1. Karta videa (#ukazka, [data-reel]) při průjezdu viewportem doroste ze zmenšené
 *    (zaoblené, s okraji) na plnou velikost – na telefonu na plnou šířku obrazovky.
 *    Proč ne CSS `animation-timeline: view()`: minifikátor při buildu sloučil
 *    `animation` + `animation-timeline` do zkratky `animation: … view()`, kterou
 *    Chrome zahodí jako neplatnou – karta se nezvětšovala vůbec.
 * 2. Běžící pás v kontaktu ([data-marquee]) jede jen s posunem stránky, sám od sebe
 *    se nehýbe (WCAG 2.2.2: nic se samo nehýbe déle než 5 s).
 *
 * Pravidla (docs/animace.md):
 * - funguje stejně s myší (Lenis) i s nativním dotykovým posunem;
 * - jen transform (`scale`, `translate`) – rozvržení se nemění (CLS 0);
 * - při posunu se nečte rozvržení (jen scrollY); rozměry se měří při startu a při
 *   změně velikosti (ResizeObserver, resize); mimo okolí viewportu se nedělá nic;
 *   will-change jen po dobu, kdy je prvek poblíž;
 * - bez JS, s prefers-reduced-motion nebo před spuštěním skriptu: karta v plné
 *   velikosti, pás stojí.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 47.99rem)');

interface Effect {
  el: HTMLElement;
  near: boolean;
  /** změří rozměry (jen při startu a změně velikosti) */
  measure(): void;
  /** zapíše stav pro danou polohu stránky (bez čtení rozvržení) */
  apply(y: number, vh: number): void;
  reset(): void;
}

/** Číselný token z tokens.css (čte se jen při startu a změně velikosti). */
function token(name: string, fallback: number) {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
}

/** Poloha prvku v dokumentu bez vlivu transformace. */
function docTop(el: HTMLElement) {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

/** Karta videa: od vjezdu horní hrany zespodu do 25 % výšky viewportu. */
function reelEffect(el: HTMLElement): Effect {
  const RANGE = 0.75;
  let top = 0;
  let s0 = 0.816;
  let last = -1;
  return {
    el,
    near: false,
    measure() {
      top = docTop(el);
      // telefon (karta na plnou šířku): na začátku ~8 % okraj z každé strany
      s0 = narrow.matches ? token('--reel-scale-start-narrow', 0.839) : token('--reel-scale-start', 0.816);
      last = -1;
    },
    apply(y, vh) {
      const p = Math.min(1, Math.max(0, (y - (top - vh)) / (vh * RANGE)));
      const e = 1 - (1 - p) * (1 - p); // plynulý dojezd
      const s = s0 + (1 - s0) * e;
      if (Math.abs(s - last) < 0.0005) return;
      last = s;
      el.style.scale = s.toFixed(4);
    },
    reset() {
      el.style.scale = '';
    },
  };
}

/** Běžící pás: posun o část ujeté dráhy, dokola po šířce jedné skupiny. */
function marqueeEffect(el: HTMLElement): Effect {
  let speed = 0.4025;
  let width = 0;
  let last = NaN;
  return {
    el,
    near: false,
    measure() {
      width = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
      speed = token('--marquee-speed', 0.4025);
      last = NaN;
    },
    apply(y) {
      if (!width) return;
      const x = -((y * speed) % width);
      if (Math.abs(x - last) < 0.25) return;
      last = x;
      el.style.translate = `${x.toFixed(1)}px 0`;
    },
    reset() {
      el.style.translate = '';
    },
  };
}

function init() {
  if (!('IntersectionObserver' in window)) return;
  const effects: Effect[] = [
    ...[...document.querySelectorAll<HTMLElement>('[data-reel]')].map(reelEffect),
    ...[...document.querySelectorAll<HTMLElement>('[data-marquee]')].map(marqueeEffect),
  ];
  if (!effects.length) return;

  let vh = 0;
  let frame = 0;
  let running = false;

  const applyAll = (all: boolean) => {
    const y = window.scrollY;
    for (const fx of effects) if (all || fx.near) fx.apply(y, vh);
  };
  const tick = () => {
    frame = 0;
    applyAll(false);
  };
  const onScroll = () => {
    if (!frame && effects.some((fx) => fx.near)) frame = requestAnimationFrame(tick);
  };
  const remeasure = () => {
    vh = window.innerHeight;
    effects.forEach((fx) => fx.measure());
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      applyAll(true);
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const fx = effects.find((f) => f.el === entry.target);
        if (!fx) continue;
        fx.near = entry.isIntersecting;
        // vrstva jen po dobu, kdy je prvek poblíž (ne trvale)
        fx.el.style.willChange = fx.near ? 'transform' : '';
        // poslední stav při odjezdu (rychlý posun, skok na kotvu)
        fx.apply(window.scrollY, vh);
      }
    },
    { rootMargin: '25% 0px' },
  );
  const ro = new ResizeObserver(remeasure);

  const start = () => {
    if (running) return;
    running = true;
    vh = window.innerHeight;
    effects.forEach((fx) => fx.measure());
    applyAll(true);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    narrow.addEventListener('change', remeasure);
    effects.forEach((fx) => io.observe(fx.el));
    ro.observe(document.body);
  };

  const stop = () => {
    if (!running) return;
    running = false;
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', remeasure);
    narrow.removeEventListener('change', remeasure);
    io.disconnect();
    ro.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    effects.forEach((fx) => {
      fx.near = false;
      fx.reset();
      fx.el.style.willChange = '';
    });
  };

  if (!reduce.matches) start();
  reduce.addEventListener('change', () => (reduce.matches ? stop() : start()));
}

init();

export {};
