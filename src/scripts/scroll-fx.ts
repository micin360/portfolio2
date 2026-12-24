/**
 * Křivka ([data-spline]) na úvodní stránce: s posunem se vykresluje od videa přes práce k tlačítku
 * „Další projekty“ a při posunu zpět mizí. Tady se měří stránka a sleduje posun; tvar trasy je
 * ve spline-route.ts, kreslení ve spline.ts.
 *
 * Pravidla (docs/animace.md):
 * - jeden pasivní posluchač posunu + requestAnimationFrame, stejně pro myš (Lenis) i nativní dotyk;
 * - při posunu se nečte rozvržení (jen scrollY); měří se při startu a při změně velikosti nebo jazyka;
 *   mimo okolí křivky se nedělá nic a po dojezdu smyčka stojí;
 * - bez JS a s prefers-reduced-motion se křivka neukazuje.
 *
 * Barva podle plochy: na práci barva jejího písma, na videu data-line, jinde --color-primary.
 */
import { createSpline, type Area } from './spline';
import { routePoints, type Block, type Layout } from './spline-route';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/** Texty, přes které křivka nesmí (obří názvy smí). */
const TEXTS = 'p, .tag, .how-btn';

/** Změří stránku (souřadnice vůči <main>). */
function measure(main: HTMLElement): { layout: Layout; areas: Area[] } {
  const origin = main.getBoundingClientRect();
  const rel = (el: Element) => {
    const b = el.getBoundingClientRect();
    return { left: b.left - origin.left, right: b.right - origin.left, top: b.top - origin.top, bottom: b.bottom - origin.top };
  };
  const one = (selector: string) => main.querySelector<HTMLElement>(selector)!;
  const range = document.createRange();
  /** Nejpravější bod textu (řádky, ne šířka odstavce). Nabíhání posouvá jen svisle, šířku nemění. */
  const textRight = (box: Element) => {
    let right = 0;
    for (const el of box.querySelectorAll(TEXTS)) {
      if (el.matches('p')) range.selectNodeContents(el);
      else range.selectNode(el);
      for (const r of range.getClientRects()) right = Math.max(right, r.right - origin.left);
    }
    return right;
  };
  /** Svislý rozsah textu z obalu bez okrajů: ten se při nabíhání nehýbe. */
  const block = (box: Element, right: number): Block => {
    const b = rel(box);
    const cs = getComputedStyle(box);
    return { textRight: textRight(box), textTop: b.top + parseFloat(cs.paddingTop), textBottom: b.bottom - parseFloat(cs.paddingBottom), right };
  };

  const W = main.clientWidth;
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim();
  const videoEl = one('[data-reel]');
  const video = rel(videoEl);
  const colored: Area[] = [{ ...video, color: videoEl.dataset.line || primary }];
  const rows: Block[][] = [];
  let rowTop = NaN;
  for (const el of main.querySelectorAll<HTMLElement>('.work')) {
    const b = rel(el);
    colored.push({ ...b, color: getComputedStyle(el).color });
    if (Math.abs(b.top - rowTop) < 2) rows[rows.length - 1].push(block(el.querySelector('.work-text')!, b.right));
    else rows.push([block(el.querySelector('.work-text')!, b.right)]);
    rowTop = b.top;
  }
  // pruhy pozadí stránky mezi barevnými plochami (ty jsou v řádcích vždy přes celou šířku)
  const areas: Area[] = [];
  let y = 0;
  for (const a of colored) {
    if (a.top > y + 0.5) areas.push({ left: 0, right: W, top: y, bottom: a.top, color: primary });
    areas.push(a);
    y = Math.max(y, a.bottom);
  }
  areas.push({ left: 0, right: W, top: y, bottom: main.offsetHeight, color: primary });

  const button = rel(one('.works-all .btn'));
  return {
    layout: {
      width: W,
      stroke: Math.min(14, Math.max(4, W * 0.01)),
      video: { top: video.top, height: video.bottom - video.top },
      caption: block(one('.video-text'), W),
      rows,
      end: { right: button.right, middle: (button.top + button.bottom) / 2 },
    },
    areas,
  };
}

function init(el: HTMLElement) {
  const main = el.parentElement as HTMLElement;
  const spline = createSpline(el);
  let vh = 0;
  let origin = 0;
  let key = '';
  let frame = 0;
  let near = false;
  let running = false;

  const tick = (now: number) => {
    frame = 0;
    // dojezd: další snímek jen dokud se nedorovná, pak smyčka stojí
    if (spline.frame(window.scrollY, vh, origin, now)) frame = requestAnimationFrame(tick);
  };
  const onScroll = () => {
    if (near) frame ||= requestAnimationFrame(tick);
  };
  const remeasure = () => {
    vh = window.innerHeight;
    origin = main.getBoundingClientRect().top + window.scrollY;
    const { layout, areas } = measure(main);
    const pts = routePoints(layout);
    const now = JSON.stringify([layout.stroke, pts, areas]);
    // jen jiná výška okna (adresní řádek): tvar platí dál a hrot plynule dojede
    if (now === key) return onScroll();
    key = now;
    el.hidden = false;
    spline.build({ pts, stroke: layout.stroke, areas });
    spline.frame(window.scrollY, vh, origin, 0, true);
  };

  const io = new IntersectionObserver(
    (entries) => {
      near = entries[entries.length - 1].isIntersecting;
      // konečný stav při odjezdu (rychlý posun, skok na kotvu)
      if (!near) spline.frame(window.scrollY, vh, origin, 0, true);
      else onScroll();
    },
    { rootMargin: '25% 0px' },
  );
  const ro = new ResizeObserver(remeasure);

  const start = () => {
    if (running) return;
    running = true;
    remeasure();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    addEventListener('langchange', remeasure);
    io.observe(el);
    // práce mají pevnou výšku: změnu textu (písmo, jazyk) je vidět jen na jejich obalu
    for (const box of [main, ...main.querySelectorAll('.work-text, .video-text')]) ro.observe(box);
  };
  const stop = () => {
    if (!running) return;
    running = false;
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', remeasure);
    removeEventListener('langchange', remeasure);
    io.disconnect();
    ro.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    near = false;
    key = '';
    spline.clear();
    el.hidden = true;
  };

  if (!reduce.matches) start();
  reduce.addEventListener('change', () => (reduce.matches ? stop() : start()));
}

const layer = document.querySelector<HTMLElement>('[data-spline]');
if (layer && 'IntersectionObserver' in window) init(layer);

export {};
