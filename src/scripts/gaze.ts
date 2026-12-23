/**
 * Portrét, který se dívá na návštěvníka ([data-gaze], src/components/GazePortrait.astro).
 *
 * Žádný 3D model: atlas předrenderovaných pohledů (mřížka sloupce × řádky + snímky
 * mrknutí) a canvas 2D, do kterého se kreslí jeden snímek; mezi sousedními snímky je
 * krátké prolnutí (--motion-state). Výroba atlasu: scripts/build-gaze.mjs,
 * návod: docs/metahuman-pohled.md.
 *
 * Kam se dívá:
 * - myš: za kurzorem s lehkým zpožděním; po chvíli klidu zpět na návštěvníka;
 * - dotyk: za prstem (pasivní posluchače, posun stránky nic nebrzdí), jinak podle polohy
 *   portrétu na obrazovce – dole vzhůru k textu, uprostřed na návštěvníka. Žádné senzory.
 *
 * Pravidla (docs/animace.md):
 * - při posunu se nečte rozvržení (jen scrollY), rozměry se měří při startu a změně velikosti;
 * - smyčka běží jen ve viewportu a jen dokud se něco mění, pak stojí;
 * - nic se samo nehýbe déle než 5 s (WCAG 2.2.2): návrat pohledu i mrkání jsou jen
 *   dozvuk pohybu návštěvníka a do ACTIVE_MS utichnou;
 * - prefers-reduced-motion, úspora dat, bez JS nebo při chybě: zůstane statický obrázek
 *   a atlas se vůbec nestahuje.
 */
interface Atlas {
  src: string;
  width: number;
  height: number;
}
interface GazeData {
  cols: number;
  rows: number;
  /** počet sloupců v atlasu */
  sheetCols: number;
  /** indexy snímků mrknutí v atlasu (pohled vpřed) */
  blink: number[];
  /** od největšího po nejmenší */
  atlases: Atlas[];
}
interface Point {
  x: number;
  y: number;
}

/** Bez pohybu myši se pohled vrátí na návštěvníka. */
const IDLE_MS = 1800;
/** Po zvednutí prstu se pohled ještě chvíli drží místa dotyku. */
const TOUCH_HOLD_MS = 700;
/** Tak dlouho po posledním pohybu návštěvníka smí začít mrknutí. */
const ACTIVE_MS = 4400;
/** Nepravidelný odstup mrknutí. */
const BLINK_GAP_MS = [1600, 4800] as const;
/** Snímek se vymění, až když pohled přejede kus za půlku mezi dvěma sousedy (bez kmitání). */
const HYSTERESIS = 0.6;
/** Telefon: kolem středu obrazovky se dívá přímo na návštěvníka. */
const DEAD_ZONE = 0.2;

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 47.99rem)');
const hover = matchMedia('(hover: hover)');

const clamp = (v: number) => Math.min(1, Math.max(-1, v));

/** Doba z CSS proměnné v ms (Chrome ji může vrátit jako „0.15s“ i „150ms“). */
function duration(name: string, fallback: number) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return fallback;
  return /[^m]s$/.test(v) ? n * 1000 : n;
}

const idle = () =>
  new Promise<void>((resolve) => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => resolve(), { timeout: 2000 });
    else setTimeout(resolve, 200);
  });

const loaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve();
    else addEventListener('load', () => resolve(), { once: true });
  });

function setup(el: HTMLElement) {
  const data = JSON.parse(el.dataset.gaze!) as GazeData;
  const canvas = el.querySelector('canvas')!;
  const { cols, rows, sheetCols, blink } = data;
  const center = { col: (cols - 1) / 2, row: (rows - 1) / 2 };

  let ctx: CanvasRenderingContext2D | null = null;
  let atlas: CanvasImageSource | null = null;
  let size: Atlas | null = null;
  /** stav před výměnou snímku – z něj se prolíná do nového */
  const before = document.createElement('canvas');
  let beforeCtx: CanvasRenderingContext2D | null = null;

  let fadeMs = 150;
  let blinkMs = 300;
  let lagMs = 150;

  // poloha portrétu v dokumentu (bez transformací) a velikost okna
  let box = { cx: 0, cy: 0, w: 0 };
  let vw = 1;
  let vh = 1;

  let touch = !hover.matches;
  let pointer: Point | null = null;
  let released = 0;
  let lastInput = -Infinity;

  const pos: Point = { x: 0, y: 0 };
  const cell = { ...center };
  let shown = -1;
  let fadeStart = 0;
  let blinkStart = 0;
  let nextBlink = 0;
  let blinks = 0;

  let visible = false;
  let raf = 0;
  let prev = 0;
  let timer = 0;

  function measure() {
    let x = 0;
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    box = { cx: x + el.offsetWidth / 2, cy: y + el.offsetHeight / 2, w: el.offsetWidth };
    vw = document.documentElement.clientWidth || 1;
    vh = window.innerHeight || 1;
    wake();
  }

  /** Kam se má dívat: −1…1 (vlevo/vpravo, nahoru/dolů z pohledu návštěvníka). */
  function target(now: number): Point {
    const cy = box.cy - window.scrollY;
    if (touch && released && now - released > TOUCH_HOLD_MS) pointer = null;
    if (pointer && (touch || now - lastInput < IDLE_MS)) {
      return { x: clamp((pointer.x - box.cx) / (vw / 2)), y: clamp((pointer.y - cy) / (vh / 2)) };
    }
    if (!touch) return { x: 0, y: 0 };
    // telefon bez dotyku: portrét dole na obrazovce → pohled nahoru k textu
    const p = clamp((cy - vh / 2) / (vh / 2));
    const v = Math.max(0, Math.abs(p) - DEAD_ZONE) / (1 - DEAD_ZONE);
    return { x: 0, y: -Math.sign(p) * v };
  }

  /** Nejbližší snímek na ose, s hysterezí kolem půlky mezi sousedy. */
  function step(v: number, n: number, current: number) {
    const g = ((v + 1) / 2) * (n - 1);
    return Math.abs(g - current) > HYSTERESIS ? Math.round(g) : current;
  }

  /** Index snímku mrknutí, nebo −1. Mrká jen při pohledu vpřed. */
  function blinkFrame(now: number, forward: boolean) {
    if (!blinkStart && forward && now >= nextBlink && now - lastInput < ACTIVE_MS) {
      blinkStart = now;
      el.dataset.gazeBlinks = String(++blinks);
    }
    if (!blinkStart) return -1;
    const i = Math.floor(((now - blinkStart) / blinkMs) * blink.length);
    if (i < blink.length) return blink[i];
    blinkStart = 0;
    nextBlink = now + BLINK_GAP_MS[0] + Math.random() * (BLINK_GAP_MS[1] - BLINK_GAP_MS[0]);
    return -1;
  }

  function drawFrame(index: number) {
    const { width: w, height: h } = size!;
    ctx!.drawImage(atlas!, (index % sheetCols) * w, Math.floor(index / sheetCols) * h, w, h, 0, 0, w, h);
  }

  function tick(now: number) {
    raf = 0;
    if (!visible || !ctx) return;
    // po pauze (smyčka stála) nepočítat celou mezeru jako jeden krok
    const dt = prev ? Math.min(50, Math.max(0, now - prev)) : 16;
    prev = now;

    const to = target(now);
    const k = 1 - Math.exp(-dt / lagMs);
    pos.x += (to.x - pos.x) * k;
    pos.y += (to.y - pos.y) * k;
    const settled = Math.hypot(to.x - pos.x, to.y - pos.y) < 0.005;
    if (settled) Object.assign(pos, to);
    cell.col = step(pos.x, cols, cell.col);
    cell.row = step(pos.y, rows, cell.row);

    const forward = settled && cell.col === center.col && cell.row === center.row && !fadeStart;
    const wasBlink = shown >= cols * rows;
    const b = blinkFrame(now, forward);
    const index = b >= 0 ? b : cell.row * cols + cell.col;

    if (index !== shown) {
      // mrknutí jde po snímcích bez prolnutí, změna směru se krátce prolne
      if (b < 0 && !wasBlink && shown >= 0) {
        beforeCtx!.globalAlpha = 1;
        beforeCtx!.drawImage(canvas, 0, 0);
        fadeStart = now;
      } else {
        fadeStart = 0;
        drawFrame(index);
      }
      shown = index;
      if (b < 0) el.dataset.gazeFrame = `${cell.col},${cell.row}`;
    }
    if (fadeStart) {
      const a = Math.min(1, (now - fadeStart) / fadeMs);
      ctx.globalAlpha = 1;
      if (a < 1) {
        ctx.drawImage(before, 0, 0);
        ctx.globalAlpha = a * a * (3 - 2 * a);
      } else {
        fadeStart = 0;
      }
      drawFrame(shown);
      ctx.globalAlpha = 1;
    }

    if (!settled || fadeStart || blinkStart) {
      raf = requestAnimationFrame(tick);
      return;
    }
    // klid: smyčka stojí, probudí ji pohyb návštěvníka nebo nejbližší plánovaná změna
    prev = 0;
    const next: number[] = [];
    if (pointer && !touch) next.push(lastInput + IDLE_MS);
    if (pointer && touch && released) next.push(released + TOUCH_HOLD_MS);
    if (forward && nextBlink < lastInput + ACTIVE_MS) next.push(nextBlink);
    const at = Math.min(...next.filter((t) => t > now - 1));
    if (Number.isFinite(at)) timer = window.setTimeout(wake, Math.max(0, at - now) + 16);
  }

  function wake() {
    if (!visible || !ctx || raf) return;
    clearTimeout(timer);
    raf = requestAnimationFrame(tick);
  }

  function sleep() {
    clearTimeout(timer);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    prev = 0;
  }

  /* ---------- vstup návštěvníka: jen uložit souřadnice, nic nečíst z rozvržení ---------- */
  const input = () => {
    lastInput = performance.now();
    wake();
  };
  const onMouse = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    touch = false;
    pointer = { x: e.clientX, y: e.clientY };
    input();
  };
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touch = true;
    released = 0;
    pointer = { x: t.clientX, y: t.clientY };
    input();
  };
  const onRelease = () => {
    released = performance.now();
    input();
  };

  const passive = { passive: true } as const;
  const visibility = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) wake();
    else sleep();
  });
  const resize = new ResizeObserver(measure);

  function listen() {
    addEventListener('pointermove', onMouse, passive);
    addEventListener('touchstart', onTouch, passive);
    addEventListener('touchmove', onTouch, passive);
    addEventListener('touchend', onRelease, passive);
    addEventListener('touchcancel', onRelease, passive);
    addEventListener('scroll', input, passive);
    addEventListener('resize', measure, passive);
    resize.observe(document.body);
    visibility.observe(el);
  }

  function unlisten() {
    removeEventListener('pointermove', onMouse);
    removeEventListener('touchstart', onTouch);
    removeEventListener('touchmove', onTouch);
    removeEventListener('touchend', onRelease);
    removeEventListener('touchcancel', onRelease);
    removeEventListener('scroll', input);
    removeEventListener('resize', measure);
    resize.disconnect();
    visibility.disconnect();
    visible = false;
    sleep();
  }

  /** Telefon a malý portrét: menší atlas. */
  function pick(): Atlas {
    const small = data.atlases[data.atlases.length - 1];
    if (narrow.matches) return small;
    const px = el.offsetWidth * Math.min(2, window.devicePixelRatio || 1);
    return px <= small.width ? small : data.atlases[0];
  }

  async function load() {
    el.dataset.gazeState = 'loading';
    // nesoupeřit o síť a procesor s obsahem stránky
    await loaded();
    await idle();
    size = pick();
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.src = size.src;
    // dekódovat předem, mimo snímky animace
    await img.decode();
    atlas = 'createImageBitmap' in window ? await createImageBitmap(img) : img;

    for (const c of [canvas, before]) {
      c.width = size.width;
      c.height = size.height;
    }
    ctx = canvas.getContext('2d', { alpha: false });
    beforeCtx = before.getContext('2d', { alpha: false });
    if (!ctx || !beforeCtx) throw new Error('canvas 2D není k dispozici');
    fadeMs = duration('--motion-state', 150);
    lagMs = fadeMs;
    blinkMs = duration('--motion-small', 300);
    drawFrame(center.row * cols + center.col);
    shown = center.row * cols + center.col;
    el.dataset.gazeFrame = `${center.col},${center.row}`;
  }

  let ready: Promise<void> | null = null;
  async function start() {
    try {
      await (ready ??= load());
    } catch (err) {
      // portrét je v pořádku i jako obrázek
      el.dataset.gazeState = 'static';
      console.warn('[pohled] atlas se nepodařilo načíst', err);
      return;
    }
    if (reduce.matches) return stop();
    measure();
    listen();
    el.dataset.gazeState = 'ready';
  }
  function stop() {
    unlisten();
    el.dataset.gazeState = 'static';
  }

  // líně: až když je portrét do jedné výšky obrazovky od viewportu
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      void start();
    },
    { rootMargin: '100% 0px' },
  );
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const init = () => {
    if (reduce.matches || saveData) {
      near.disconnect();
      stop();
    } else {
      near.observe(el);
    }
  };
  init();
  reduce.addEventListener('change', init);
}

if ('IntersectionObserver' in window && 'ResizeObserver' in window) {
  document.querySelectorAll<HTMLElement>('[data-gaze]').forEach(setup);
}

export {};
