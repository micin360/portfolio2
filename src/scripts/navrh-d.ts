/**
 * Návrh D (/navrhy/d/): lišta, křivka a „Pustit video“.
 *
 * - Lišta [data-d-head] při posunu dolů odjede, při posunu nahoru se vrátí (jen transform).
 * - Křivka [data-d-spline] je stejná jako na úvodní stránce (src/scripts/spline.ts), jen má jinou
 *   trasu: za obrázky vede volně, vedle textů v pruhu, který jim rozvržení nechává prázdný
 *   (--lane, mezera mezi sloupci). Text proto nikdy nekříží.
 * - Jeden pasivní posluchač posunu + requestAnimationFrame; rozměry se čtou jen při startu
 *   a změně velikosti.
 * - Omezený pohyb: lišta stojí, křivka se neukazuje.
 */
import { createSpline } from './spline';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 48rem)');
/** Menší posun lištu nepřepne (chvění prstu, dojezd). */
const HEAD_DELTA = 6;

type Pt = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };

const head = document.querySelector<HTMLElement>('[data-d-head]');
const layer = document.querySelector<HTMLElement>('[data-d-spline]');
const main = document.querySelector<HTMLElement>('main')!;
const q = (sel: string, root: ParentNode = document) => root.querySelector<HTMLElement>(sel);

/** Obdélník v souřadnicích <main> bez vlivu transformací (nabíhání, růst videa). */
function box(el: HTMLElement): Box {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== main; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** Trasa křivky podle skutečného rozvržení. */
function route(W: number): Pt[] {
  const video = box(q('#video .video-full')!);
  const caption = box(q('#video .video-text')!);
  const title = box(q('#prace .works-head')!);
  const end = box(q('#prace .works-all')!);
  const works = [...document.querySelectorAll<HTMLElement>('#prace .work')].map((el) => ({
    pair: el.dataset.pair,
    over: el.classList.contains('work--over'),
    li: box(el),
    pic: box(q('.work-pic', el)!),
    text: box(q('.work-text', el)!),
  }));
  const big = wide.matches;
  // prázdný pruh vpravo vedle textů
  const lane = big ? W * 0.94 : W - 22;
  const pts: Pt[] = [
    { x: W * 0.5, y: video.y + video.h * 0.4 },
    { x: lane, y: video.y + video.h * 0.85 },
    { x: lane, y: video.y + video.h },
    { x: lane, y: caption.y + caption.h },
    { x: W * 0.62, y: (caption.y + caption.h + title.y) / 2 },
    { x: lane, y: title.y },
    { x: lane, y: title.y + title.h },
  ];

  for (let i = 0; i < works.length; i++) {
    const { li, pic, text, pair, over } = works[i];
    const next = works[i + 1];
    if (big && pair && next?.pair === pair) {
      // dvojice: mezerou mezi sloupci
      const x = (li.x + li.w + next.li.x) / 2;
      const top = Math.min(li.y, next.li.y);
      const firstText = Math.min(text.y, next.text.y);
      const bottom = Math.max(li.y + li.h, next.li.y + next.li.h);
      const gap = next.li.x - li.x - li.w;
      const sway = gap > W * 0.12 ? gap * 0.18 : 0;
      const h = firstText - top;
      pts.push({ x: x + sway, y: top + h * 0.4 }, { x: x - sway, y: top + h * 0.7 }, { x, y: firstText }, { x, y: bottom });
      pts.push({ x, y: bottom + 32 });
      i++;
    } else if (big && over) {
      // text leží na obrázku, křivka je celá za ním
      pts.push({ x: W * 0.3, y: pic.y + pic.h * 0.45 }, { x: W * 0.5, y: pic.y + pic.h * 0.9 });
    } else {
      pts.push(
        { x: W * 0.22, y: pic.y + pic.h * 0.45 },
        { x: lane, y: pic.y + pic.h * 0.86 },
        { x: lane, y: pic.y + pic.h },
        { x: lane, y: li.y + li.h },
      );
      if (!big) pts.push({ x: W * 0.8, y: li.y + li.h + 28 });
    }
  }
  pts.push({ x: big ? W * 0.3 : W * 0.75, y: end.y + end.h / 2 });
  return pts;
}

function init() {
  const spline = layer && createSpline(layer);
  let vh = 0;
  let origin = 0;
  let last = window.scrollY;
  let frame = 0;
  let headH = 0;
  let key = '';

  const headAt = (y: number) => {
    if (!head) return;
    if (y < headH) head.classList.remove('is-away');
    else if (Math.abs(y - last) < HEAD_DELTA) return;
    else head.classList.toggle('is-away', y > last);
    last = y;
  };

  const tick = () => {
    frame = 0;
    if (reduce.matches) return;
    headAt(window.scrollY);
    if (spline?.frame(window.scrollY, vh, origin)) frame = requestAnimationFrame(tick);
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const measure = () => {
    headH = head?.offsetHeight ?? 0;
    if (!layer || !spline) return;
    if (reduce.matches) {
      head?.classList.remove('is-away');
      spline.clear();
      layer.hidden = true;
      key = '';
      return;
    }
    vh = window.innerHeight;
    origin = main.offsetTop;
    const W = main.clientWidth;
    const pts = route(W);
    const now = JSON.stringify([W, pts]);
    if (now !== key) {
      key = now;
      const text = [...document.querySelectorAll<HTMLElement>('#video :is(h2, p), #prace :is(h2, h3, p, .btn)')].map(box);
      layer.hidden = false;
      spline.build({ pts, width: W, stroke: Math.min(14, Math.max(4, W * 0.01)), text });
    }
    spline.frame(window.scrollY, vh, origin, true);
  };

  measure();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure, { passive: true });
  new ResizeObserver(measure).observe(main);
  reduce.addEventListener('change', measure);
}

/** „Pustit video“: dojede k videu a tam ho spustí. Bez JS je to obyčejná kotva. */
function playButton() {
  const button = q('[data-d-play]');
  button?.addEventListener('click', () => {
    const poster = q('#video [data-video-src]');
    if (!poster) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        poster.click();
      },
      { threshold: 0.4 },
    );
    io.observe(poster);
  });
}

init();
playButton();
