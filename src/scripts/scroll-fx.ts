import { createSpline } from './spline';

/**
 * Efekty řízené polohou stránky (úvodní stránka) – jeden pasivní posluchač posunu
 * + requestAnimationFrame pro všechny:
 *
 * 1. Karta videa (#ukazka, [data-reel]) při průjezdu viewportem doroste ze zmenšené
 *    (zaoblené, s okraji) na plnou velikost – na telefonu na plnou šířku obrazovky.
 *    Proč ne CSS `animation-timeline: view()`: minifikátor při buildu sloučil
 *    `animation` + `animation-timeline` do zkratky `animation: … view()`, kterou
 *    Chrome zahodí jako neplatnou – karta se nezvětšovala vůbec.
 * 2. Křivka ([data-spline], src/scripts/spline.ts) se s posunem vykresluje přes
 *    #ukazka → #prace a při posunu zpět mizí (lehký dojezd). Vedle textů jede v pruhu,
 *    který jim rozvržení nechává prázdný (--lane), za barevnými plochami prací je schovaná
 *    a vidět je v mezerách mezi nimi. Text proto nikdy nekříží.
 *
 * Pravidla (docs/animace.md):
 * - funguje stejně s myší (Lenis) i s nativním dotykovým posunem;
 * - jen transform (`scale`) – rozvržení se nemění (CLS 0);
 * - při posunu se nečte rozvržení (jen scrollY); rozměry se měří při startu a při
 *   změně velikosti (ResizeObserver, resize); mimo okolí viewportu se nedělá nic;
 *   will-change jen po dobu, kdy je prvek poblíž;
 * - bez JS, s prefers-reduced-motion nebo před spuštěním skriptu: karta v plné
 *   velikosti, křivka se neukazuje.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 47.99rem)');

interface Effect {
  el: HTMLElement;
  near: boolean;
  /** změří rozměry (jen při startu a změně velikosti) */
  measure(): void;
  /** zapíše stav pro danou polohu stránky (bez čtení rozvržení); true = chce další snímek (dojezd) */
  apply(y: number, vh: number, instant?: boolean): boolean | void;
  reset(): void;
  /** vrstva (will-change) po dobu, kdy je prvek poblíž; u velkých prvků ne */
  layer?: boolean;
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

/** Obdélník prvku vůči počátku (bez vlivu transformací – vstupní animace, měřítko karty). */
function docRect(el: HTMLElement, originTop: number) {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y: y - originTop, w: el.offsetWidth, h: el.offsetHeight };
}

const wide = matchMedia('(min-width: 48rem)');

/** Trasa křivky podle skutečného rozvržení (souřadnice vůči <main>). */
function splineRoute(W: number, box: (selector: string) => ReturnType<typeof docRect>) {
  const big = wide.matches;
  const video = box('[data-reel]');
  const caption = box('#ukazka .video-text');
  const head = box('#prace .works-head');
  const end = box('#prace .works-all .btn');
  // řádky prací: dvojice vedle sebe je jeden
  const rows: { top: number; bottom: number }[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('#prace .work')) {
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.top - top) < 2) last.bottom = Math.max(last.bottom, bottom);
    else rows.push({ top, bottom });
  }
  const shift = box('#prace .work').y - rows[0].top;
  // prázdný pruh vpravo vedle textů
  const lane = big ? W * 0.94 : W - 22;
  const pts = [
    { x: W * 0.5, y: video.y + video.h * 0.4 },
    { x: lane, y: video.y + video.h * 0.85 },
    { x: lane, y: video.y + video.h },
    { x: lane, y: caption.y + caption.h },
    { x: W * 0.62, y: (caption.y + caption.h + head.y) / 2 },
    { x: lane, y: head.y },
    { x: lane, y: head.y + head.h },
  ];
  // v mezerách střídavě zprava doleva a zpět
  rows.forEach((r, i) => {
    const next = rows[i + 1];
    if (!next) return;
    const [from, to] = i % 2 ? [0.24, 0.6] : [0.76, 0.4];
    pts.push({ x: W * from, y: r.bottom + shift }, { x: W * to, y: next.top + shift });
  });
  // konec vedle tlačítka „Další projekty“
  const x = Math.min(W - 22, end.x + end.w + (big ? W * 0.08 : 32));
  pts.push({ x: big ? W * 0.62 : W * 0.8, y: rows[rows.length - 1].bottom + shift }, { x, y: end.y + end.h / 2 });
  return pts;
}

function splineEffect(el: HTMLElement): Effect {
  const main = el.parentElement as HTMLElement;
  const spline = createSpline(el);
  let origin = 0;
  let key = '';
  return {
    el,
    near: false,
    layer: false,
    measure() {
      origin = docTop(main);
      const W = main.clientWidth;
      const pts = splineRoute(W, (selector) => docRect(document.querySelector<HTMLElement>(selector)!, origin));
      const now = JSON.stringify([W, pts]);
      if (now === key) return;
      key = now;
      const text = [...document.querySelectorAll<HTMLElement>('#ukazka .video-text > *, #prace .works-head > *, #prace .works-all .btn')].map((t) =>
        docRect(t, origin),
      );
      el.hidden = false;
      spline.build({ pts, width: W, stroke: Math.min(14, Math.max(4, W * 0.01)), text });
    },
    apply(y, vh, instant) {
      return spline.frame(y, vh, origin, instant);
    },
    reset() {
      spline.clear();
      el.hidden = true;
      key = '';
    },
  };
}

function init() {
  if (!('IntersectionObserver' in window)) return;
  const effects: Effect[] = [
    ...[...document.querySelectorAll<HTMLElement>('[data-reel]')].map(reelEffect),
    ...[...document.querySelectorAll<HTMLElement>('[data-spline]')].map(splineEffect),
  ];
  if (!effects.length) return;

  let vh = 0;
  let frame = 0;
  let running = false;

  const applyAll = (all: boolean, instant = false) => {
    const y = window.scrollY;
    let more = false;
    for (const fx of effects) if ((all || fx.near) && fx.apply(y, vh, instant)) more = true;
    return more;
  };
  const tick = () => {
    frame = 0;
    // dojezd (křivka): další snímek jen dokud se nedorovná, pak smyčka stojí
    if (applyAll(false)) frame = requestAnimationFrame(tick);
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
      applyAll(true, true);
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const fx = effects.find((f) => f.el === entry.target);
        if (!fx) continue;
        fx.near = entry.isIntersecting;
        // vrstva jen po dobu, kdy je prvek poblíž (ne trvale)
        if (fx.layer !== false) fx.el.style.willChange = fx.near ? 'transform' : '';
        // poslední stav při odjezdu (rychlý posun, skok na kotvu)
        fx.apply(window.scrollY, vh, true);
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
    applyAll(true, true);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    narrow.addEventListener('change', remeasure);
    wide.addEventListener('change', remeasure);
    effects.forEach((fx) => io.observe(fx.el));
    ro.observe(document.body);
  };

  const stop = () => {
    if (!running) return;
    running = false;
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', remeasure);
    narrow.removeEventListener('change', remeasure);
    wide.removeEventListener('change', remeasure);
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
