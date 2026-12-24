/**
 * Křivka ([data-spline]) přes celou úvodní stránku: začíná nad horním okrajem, s posunem se vykresluje
 * dolů a v kontaktu ([data-spline-end]) se rozplyne do 3D scény. Tady se měří stránka a sleduje
 * posun; tvar trasy je ve spline-route.ts, kreslení ve spline.ts.
 *
 * Pravidla (docs/animace.md):
 * - jeden pasivní posluchač posunu + requestAnimationFrame, stejně pro myš (Lenis) i nativní dotyk;
 * - při posunu se nečte rozvržení (jen scrollY); měří se při startu a při změně velikosti nebo jazyka;
 *   po dojezdu smyčka stojí;
 * - bez JS a s prefers-reduced-motion se křivka neukazuje.
 *
 * Barva podle plochy: na barevné ploše (.work-color) barva jejího písma, jinde --color-primary.
 */
import { createSpline, type Area } from './spline';
import { routePoints, type Layout, type Rect } from './spline-route';
import { TWIN_HEAD } from '../lib/face';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/** Čemu se křivka vyhne: věty, štítky, tlačítka a odkazy. Přes obří nadpisy (.big) a obrázky smí. */
const TEXTS = 'p:not(.visually-hidden), .screen-label, .tag, .btn, .how-btn, .play, .focus-lead, .focus-window, .step, .exp span';
/** Kde v 3D scéně kontaktu křivka končí (podíl šířky a výšky): v modré záři na pozadí scény.
 * `slide`: o kolik smí uhnout do strany, aby poslední oblouk nebyl ostrý. */
const END = { x: 0.65, y: 0.36, slide: 0.2 };
/** Když by konec padl za nadpis kontaktu, posune se nad něj (o `gap` px), ale ne výš než `top`. */
const END_ABOVE = { gap: 24, top: 0.18 };

/** Změří stránku (souřadnice vůči <main>). */
function measure(main: HTMLElement, soft: HTMLElement): { layout: Layout; areas: Area[] } {
  const origin = main.getBoundingClientRect();
  const rel = (b: DOMRect, lift = 0): Rect => ({
    left: b.left - origin.left,
    right: b.right - origin.left,
    top: b.top - origin.top - lift,
    bottom: b.bottom - origin.top - lift,
  });
  // nabíhající prvek je při měření ještě posunutý (jen svisle): počítá se s jeho konečnou polohou
  const lifts = new Map<Element, number>();
  const liftOf = (el: Element) => {
    const box = el.closest('[data-reveal]');
    if (!box) return 0;
    let y = lifts.get(box);
    if (y === undefined) {
      const { transform } = getComputedStyle(box);
      lifts.set(box, (y = transform === 'none' ? 0 : new DOMMatrix(transform).m42));
    }
    return y;
  };

  const range = document.createRange();
  const solids: Rect[][] = [];
  for (const el of main.querySelectorAll(TEXTS)) {
    const lift = liftOf(el);
    if (el.matches('p')) range.selectNodeContents(el);
    const rects = el.matches('p') ? [...range.getClientRects()] : [el.getBoundingClientRect()];
    solids.push(rects.filter((r) => r.width > 1 && r.height > 1).map((r) => rel(r, lift)));
  }
  // popisky pod ukázkami se posouvají do strany, křivka proto vede vedle celého jejich řádku
  for (const el of main.querySelectorAll('[data-carousel]')) {
    const box = rel(el.getBoundingClientRect());
    const captions = [...el.querySelectorAll('.caption')].map((c) => rel(c.getBoundingClientRect()));
    solids.push([{ ...box, left: 0, top: Math.min(...captions.map((c) => c.top)), bottom: Math.max(...captions.map((c) => c.bottom)) }]);
  }
  // obličej dvojníka: v renderu, a když je na webu živý model, i v jeho záběru
  const twin = main.querySelector('[data-twin-view]');
  if (twin) {
    const b = rel(twin.getBoundingClientRect());
    const [w, h] = [b.right - b.left, b.bottom - b.top];
    const heads = [TWIN_HEAD.render, ...(main.querySelector('[data-twin-model]') ? [TWIN_HEAD.live] : [])];
    solids.push(heads.map(([l, t, r, d]) => ({ left: b.left + w * l, top: b.top + h * t, right: b.left + w * r, bottom: b.top + h * d })));
  }

  const W = main.clientWidth;
  const root = getComputedStyle(document.documentElement);
  const primary = root.getPropertyValue('--color-primary').trim();
  const end = rel(soft.getBoundingClientRect());
  const endH = end.bottom - end.top;
  const title = soft.closest('section')?.querySelector('h2');
  const room = title ? (rel(title.getBoundingClientRect(), liftOf(title)).top - END_ABOVE.gap - end.top) / endH : 1;
  // nad nadpisem není místo (nízký displej): záře zůstane za ním, je pod textem
  const endY = room < END_ABOVE.top ? END.y : Math.min(END.y, room);
  const colored: Area[] = [...main.querySelectorAll<HTMLElement>('.work-color')]
    .map((el) => ({ ...rel(el.getBoundingClientRect()), color: getComputedStyle(el).color }))
    .sort((a, b) => a.top - b.top || a.left - b.left);
  colored.push({ ...end, color: primary, host: soft });
  // zbytek stránky mezi barevnými plochami (ty jsou v řádcích vždy přes celou šířku)
  const areas: Area[] = [];
  let y = 0;
  for (const a of colored) {
    if (a.top > y + 0.5) areas.push({ left: 0, right: W, top: y, bottom: a.top, color: primary });
    areas.push(a);
    y = Math.max(y, a.bottom);
  }

  return {
    layout: {
      width: W,
      stroke: Math.min(14, Math.max(4, W * 0.01)),
      solids,
      end: { x: W * END.x, slide: W * END.slide, y: end.top + endH * endY },
    },
    areas,
  };
}

function init(el: HTMLElement, soft: HTMLElement) {
  const main = el.parentElement as HTMLElement;
  const spline = createSpline(el);
  let vh = 0;
  let origin = 0;
  let key = '';
  let frame = 0;
  let running = false;
  // po načtení nahoře se křivka plynule vykreslí od okraje stránky
  let intro = false;

  const tick = (now: number) => {
    frame = 0;
    // dojezd: další snímek jen dokud se nedorovná, pak smyčka stojí
    if (window.scrollY > 0) intro = false;
    if (spline.frame(window.scrollY, vh, origin, now, { free: intro })) frame = requestAnimationFrame(tick);
    else intro = false;
  };
  const onScroll = () => {
    frame ||= requestAnimationFrame(tick);
  };
  const remeasure = () => {
    vh = window.innerHeight;
    origin = main.getBoundingClientRect().top + window.scrollY;
    const { layout, areas } = measure(main, soft);
    const now = JSON.stringify([layout, areas.map(({ host, ...a }) => a)], (_, v) => (typeof v === 'number' ? Math.round(v * 2) / 2 : v));
    // jen jiná výška okna (adresní řádek): tvar platí dál a hrot plynule dojede
    if (now === key) return onScroll();
    key = now;
    el.hidden = false;
    spline.build({ pts: routePoints(layout), stroke: layout.stroke, areas });
    if (intro) onScroll();
    else spline.frame(window.scrollY, vh, origin, 0, { instant: true });
  };

  const ro = new ResizeObserver(remeasure);

  const start = () => {
    if (running) return;
    running = true;
    intro = window.scrollY < 1;
    remeasure();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', remeasure, { passive: true });
    addEventListener('langchange', remeasure);
    // obrazovky mají pevnou výšku: změnu textu (písmo, jazyk) je vidět jen na jejich obalech
    for (const box of [main, ...main.querySelectorAll('.work-text, .video-text, .screen-text, .contact-text')]) ro.observe(box);
  };
  const stop = () => {
    if (!running) return;
    running = false;
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', remeasure);
    removeEventListener('langchange', remeasure);
    ro.disconnect();
    cancelAnimationFrame(frame);
    frame = 0;
    key = '';
    spline.clear();
    el.hidden = true;
  };

  // výpočet trasy až po načtení a v klidu: nesoupeří s prvním vykreslením ani s renderem v úvodu
  const later = () => ('requestIdleCallback' in window ? requestIdleCallback(() => reduce.matches || start(), { timeout: 1000 }) : reduce.matches || start());
  if (document.readyState === 'complete') later();
  else addEventListener('load', later, { once: true });
  reduce.addEventListener('change', () => (reduce.matches ? stop() : start()));
}

const layer = document.querySelector<HTMLElement>('[data-spline]');
const soft = document.querySelector<HTMLElement>('[data-spline-end]');
if (layer && soft) init(layer, soft);

export {};
