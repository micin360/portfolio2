/**
 * Kreslení křivky, která se s posunem stránky postupně vykresluje a při posunu zpět mizí. Leží nad
 * obsahem; barvu má podle plochy, nad kterou právě je. V kontaktu se rozostří a splyne s 3D scénou.
 * Trasu počítá spline-route.ts, rozměry a posun dodává scroll-fx.ts.
 *
 * Technika (docs/animace.md, výjimka „čára při posunu“):
 * - Křivka se jednou (při startu a změně velikosti / jazyka) navzorkuje na lomenou čáru a rozdělí
 *   na krátké úseky (nejvýš ~220 px na výšku). Při posunu se mění `stroke-dashoffset` jen u úseku
 *   s hrotem, takže prohlížeč překresluje malou plochu kolem hrotu. Hotové úseky se nepřekreslují.
 * - Barva: úsek má pro každou plochu, do které zasahuje, vlastní <svg> přesně přes jejich průnik
 *   a v něm tutéž čáru v barvě pro tuto plochu. Co přesahuje, ořízne okraj <svg>, proto je
 *   přechod na hraně plochy ostrý i uprostřed dvojice. Žádný mix-blend-mode, maska ani clip-path.
 * - Měkký konec (plocha s `host`): čára cestou zeslábne a pod ní leží předem připravená záře
 *   (`glow`): víc tahů přes sebe, čím širší, tím slabší. Je statická, s posunem se mění jen její
 *   průhlednost. Obojí je ve vlastní vrstvě nad scénou a pod textem. Žádný CSS filter.
 * - Hrot drží výšku TIP obrazovky, i při rychlém posunu zůstane mezi TIP_MIN a TIP_MAX. Poloha se
 *   počítá jen ze scrollY (binární hledání v předpočítaných výškách bodů), rozvržení se nečte.
 * - Dojezd: vykreslená délka jde za cílem jako tlumená pružina bez překmitu. Rychlost se nikdy
 *   nezmění skokem, takže se čára i při přichycení hladce rozjede a dojede.
 * - prefers-reduced-motion a bez JS: křivka se neukazuje.
 */
import { sampleRoute, type Knot } from './spline-route';

const NS = 'http://www.w3.org/2000/svg';
/** Výška hrotu jako část výšky viewportu. */
const TIP = 0.75;
const TIP_MIN = 0.65;
const TIP_MAX = 0.85;
/** Tuhost dojezdu (1/s): vyšší = čára se drží těsněji u posunu. */
const STIFFNESS = 12;
/** Maximální výška a délka jednoho úseku (px). */
const CHUNK_H = 220;
const CHUNK_LEN = 420;
/** Záře na konci: počet tahů, šířka nejširšího (násobek čáry) a krytí jednoho tahu. */
const GLOW_LAYERS = 12;
const GLOW_WIDTH = 22;
const GLOW_ALPHA = 0.055;

/** Plocha stránky a barva, kterou na ní křivka má. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
  color: string;
  /** vlastní vrstva pro měkký konec křivky (její levý horní roh = roh plochy) */
  host?: HTMLElement;
}

interface Chunk {
  svgs: SVGSVGElement[];
  paths: SVGPathElement[];
  from: number;
  len: number;
  /** poslední zapsaný stav: -1 skryto, Infinity celé, jinak vykreslená délka */
  state: number;
}

export interface SplineGeometry {
  pts: Knot[];
  stroke: number;
  /** plochy, které dohromady pokrývají celou trasu a nepřekrývají se */
  areas: Area[];
}

const el = (name: string, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};
const pathOf = (pts: { x: number; y: number }[]) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');

/** Svislý přechod krytí barvy: [výška, krytí] v souřadnicích stránky. */
function fade(id: string, color: string, stops: [number, number][]) {
  const [y1, y2] = [stops[0][0], stops[stops.length - 1][0]];
  const g = el('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1, y2 });
  for (const [y, a] of stops) g.append(el('stop', { offset: (y - y1) / (y2 - y1), 'stop-color': color, 'stop-opacity': a }));
  return g;
}

/** Statická záře měkkého konce přes celou plochu: tahy od úzkých po široké a rozptýlené světlo na konci. */
function glow(area: Area, tail: { x: number; y: number }[], stroke: number) {
  const [w, end] = [area.right - area.left, tail[tail.length - 1]];
  const long = end.y - area.top;
  const at = (k: number) => area.top + long * k;
  const r = Math.min(w * 0.34, long * 0.75);
  const h = Math.min(area.bottom, end.y + r) - area.top;
  const svg = el('svg', { viewBox: `${area.left} ${area.top} ${w} ${h}`, width: w, height: h }) as SVGSVGElement;
  svg.style.cssText = 'left:0;top:0;opacity:0';
  const defs = el('defs', {});
  // čára sama cestou zeslábne
  defs.append(fade('spline-core', area.color, [[at(0), 1], [at(0.3), 0.9], [at(0.65), 0.35], [at(0.92), 0]]));
  const light = el('radialGradient', { id: 'spline-light', gradientUnits: 'userSpaceOnUse', cx: end.x, cy: end.y, r });
  for (const [o, a] of [[0, 0.3], [0.35, 0.16], [0.7, 0.045], [1, 0]]) light.append(el('stop', { offset: o, 'stop-color': area.color, 'stop-opacity': a }));
  defs.append(light);
  svg.append(defs, el('circle', { cx: end.x, cy: end.y, r, fill: 'url(#spline-light)' }));
  const d = pathOf(tail);
  for (let i = 1; i <= GLOW_LAYERS; i++) {
    const k = i / GLOW_LAYERS;
    // širší tahy začínají níž, takže se čára cestou rozšiřuje
    defs.append(fade(`spline-glow-${i}`, area.color, [[at(0.1 + 0.4 * k), 0], [at(0.45 + 0.3 * k), GLOW_ALPHA], [at(0.8), GLOW_ALPHA * 0.8], [at(1), 0]]));
    svg.append(el('path', { d, fill: 'none', stroke: `url(#spline-glow-${i})`, 'stroke-width': stroke * (1 + (GLOW_WIDTH - 1) * k ** 1.4), 'stroke-linejoin': 'round' }));
  }
  return svg;
}

export function createSpline(container: HTMLElement) {
  let chunks: Chunk[] = [];
  let ys: number[] = [];
  let lens: number[] = [];
  let total = 0;
  let drawn = 0;
  let speed = 0;
  let lastTime = 0;
  let lastProgress = -1;
  /** měkký konec: vrstva záře a délka, na které začíná */
  let soft: { svg: SVGSVGElement; from: number; shown: number } | null = null;
  let hosts: HTMLElement[] = [];

  function build({ pts: points, stroke, areas }: SplineGeometry) {
    chunks = [];
    const pts = sampleRoute(points);
    lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    ys = pts.map((p) => p.y);
    total = lens[lens.length - 1];
    const layers = new Map<HTMLElement, DocumentFragment>([[container, document.createDocumentFragment()]]);
    soft = null;
    let floor = ys[ys.length - 1] + stroke;
    for (const a of areas) {
      if (!a.host) continue;
      floor = a.top;
      const first = Math.max(1, ys.findIndex((y) => y > a.top));
      const svg = glow(a, pts.slice(first - 1), stroke);
      const frag = document.createDocumentFragment();
      frag.append(svg);
      layers.set(a.host, frag);
      soft = { svg, from: lens[first - 1], shown: 0 };
    }

    let start = 0;
    while (start < pts.length - 1) {
      let end = start + 1;
      while (end < pts.length - 1 && ys[end + 1] - ys[start] <= CHUNK_H && lens[end + 1] - lens[start] <= CHUNK_LEN) end++;
      const seg = pts.slice(start, end + 1);
      const xs = seg.map((p) => p.x);
      const box = {
        left: Math.min(...xs) - stroke,
        top: ys[start] - stroke,
        right: Math.max(...xs) + stroke,
        bottom: ys[end] + stroke,
      };
      const d = pathOf(seg);
      const len = lens[end] - lens[start];
      const chunk: Chunk = { svgs: [], paths: [], from: lens[start], len, state: -1 };
      for (const a of areas) {
        const left = Math.max(box.left, a.left);
        const top = Math.max(box.top, a.top);
        const w = Math.min(box.right, a.right) - left;
        const h = Math.min(box.bottom, a.bottom) - top;
        if (w <= 0 || h <= 0) continue;
        const svg = el('svg', { viewBox: `${left} ${top} ${w} ${h}`, width: w, height: h }) as SVGSVGElement;
        svg.style.left = `${left - (a.host ? a.left : 0)}px`;
        svg.style.top = `${top - (a.host ? a.top : 0)}px`;
        svg.style.visibility = 'hidden';
        const path = el('path', {
          d,
          fill: 'none',
          stroke: a.host ? 'url(#spline-core)' : a.color,
          'stroke-width': stroke,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'stroke-dasharray': `${len.toFixed(1)} ${(len + stroke * 4).toFixed(1)}`,
        }) as SVGPathElement;
        svg.append(path);
        layers.get(a.host ?? container)!.append(svg);
        chunk.svgs.push(svg);
        chunk.paths.push(path);
      }
      chunks.push(chunk);
      start = end;
    }
    for (const host of hosts) if (!layers.has(host)) host.replaceChildren();
    hosts = [...layers.keys()];
    for (const [host, frag] of layers) host.replaceChildren(frag);
    // vrstva nad obsahem končí tam, kde začíná měkký konec: nad scénu a text v kontaktu nezasahuje
    container.style.height = `${Math.ceil(floor)}px`;
    // začátek a konec křivky (svisle, vůči kontejneru) – kontrola přepočtu v testech
    container.dataset.from = String(Math.round(ys[0]));
    container.dataset.to = String(Math.round(ys[ys.length - 1]));
    lastProgress = -1;
  }

  /** Délka křivky ve výšce y (hrot) – binární hledání, výšky bodů jen rostou. */
  function lengthAt(y: number) {
    if (!ys.length || y <= ys[0]) return 0;
    if (y >= ys[ys.length - 1]) return total;
    let lo = 0;
    let hi = ys.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ys[mid] <= y) lo = mid;
      else hi = mid;
    }
    const k = (y - ys[lo]) / Math.max(1e-6, ys[hi] - ys[lo]);
    return lens[lo] + (lens[hi] - lens[lo]) * k;
  }

  /** Zapíše vykreslenou délku – mění se jen úseky, jejichž stav se změnil. */
  function paint() {
    for (const c of chunks) {
      const s = drawn <= c.from ? -1 : drawn >= c.from + c.len ? Infinity : drawn - c.from;
      if (s === c.state) continue;
      const toggled = (s === -1) !== (c.state === -1);
      c.state = s;
      if (s !== -1) {
        const off = (s === Infinity ? 0 : c.len - s).toFixed(1);
        for (const p of c.paths) p.style.strokeDashoffset = off;
      }
      if (toggled) for (const svg of c.svgs) svg.style.visibility = s === -1 ? 'hidden' : '';
    }
    if (soft) {
      // záře se rozsvítí postupně, o kousek za hrotem
      const k = Math.min(1, Math.max(0, (drawn - soft.from) / Math.max(1, total - soft.from)));
      const shown = Math.round(k * k * 100) / 100;
      if (shown !== soft.shown) {
        soft.shown = shown;
        soft.svg.style.opacity = String(shown);
        soft.svg.style.willChange = shown > 0 && shown < 1 ? 'opacity' : '';
      }
    }
    const progress = total ? Math.round((drawn / total) * 1000) / 1000 : 0;
    if (progress !== lastProgress) {
      lastProgress = progress;
      container.dataset.progress = String(progress);
    }
  }

  return {
    build,
    /**
     * Jeden snímek: cíl podle scrollY, plynulý dojezd. Vrací true, když ještě nedojelo.
     * `free`: první vykreslení po načtení, hrot smí dojet ze začátku křivky.
     */
    frame(scrollY: number, vh: number, originTop: number, now: number, { instant = false, free = false } = {}) {
      const top = scrollY - originTop;
      const target = lengthAt(top + vh * TIP);
      // po klidu začíná krok jedním snímkem, ne celou dobou stání
      const dt = lastTime ? Math.min(0.064, Math.max(0, (now - lastTime) / 1000)) : 1 / 60;
      const gap = drawn - target;
      const push = (speed + STIFFNESS * gap) * dt;
      const decay = Math.exp(-STIFFNESS * dt);
      let next = target + (gap + push) * decay;
      speed = (speed - STIFFNESS * push) * decay;
      if (!free) {
        // rychlý posun: hrot nezaostane ani nepředběhne spodní část obrazovky, jede s ní
        const kept = Math.min(lengthAt(top + vh * TIP_MAX), Math.max(lengthAt(top + vh * TIP_MIN), next));
        if (kept !== next) speed = dt ? (kept - drawn) / dt : 0;
        next = kept;
      }
      const done = instant || (Math.abs(next - target) < 0.5 && Math.abs(speed) < 5);
      drawn = done ? target : Math.min(total, Math.max(0, next));
      if (done) speed = 0;
      lastTime = done ? 0 : now;
      paint();
      return !done;
    },
    clear() {
      for (const host of hosts) host.replaceChildren();
      hosts = [];
      soft = null;
      chunks = [];
      drawn = speed = lastTime = 0;
      delete container.dataset.progress;
    },
  };
}
