/**
 * Kreslení křivky, která se s posunem stránky postupně vykresluje a při posunu zpět mizí. Leží nad
 * obsahem; barvu má podle plochy, nad kterou právě je. Trasu počítá spline-route.ts, rozměry a posun
 * dodává scroll-fx.ts.
 *
 * Technika (docs/animace.md, výjimka „čára při posunu“):
 * - Křivka se jednou (při startu a změně velikosti / jazyka) navzorkuje na lomenou čáru a rozdělí
 *   na krátké úseky (nejvýš ~220 px na výšku). Při posunu se mění `stroke-dashoffset` jen u úseku
 *   s hrotem, takže prohlížeč překresluje malou plochu kolem hrotu. Hotové úseky se nepřekreslují.
 * - Barva: úsek má pro každou plochu, do které zasahuje, vlastní <svg> přesně přes jejich průnik
 *   a v něm tutéž čáru v barvě pro tuto plochu. Co přesahuje, ořízne okraj <svg>, proto je
 *   přechod na hraně plochy ostrý i uprostřed dvojice. Žádný mix-blend-mode, maska ani clip-path.
 * - Hrot drží výšku SPLINE_TIP obrazovky; poloha se počítá jen ze scrollY (binární hledání
 *   v předpočítaných výškách bodů), rozvržení se při posunu nečte.
 * - Dojezd: vykreslená délka jde za cílem jako tlumená pružina bez překmitu. Rychlost se nikdy
 *   nezmění skokem, takže se čára i při přichycení na práci plynule rozjede a dojede.
 * - prefers-reduced-motion a bez JS: křivka se neukazuje.
 */
import { sampleRoute, type Pt } from './spline-route';

const NS = 'http://www.w3.org/2000/svg';
/** Výška hrotu jako část výšky viewportu. */
const SPLINE_TIP = 0.62;
/** Tuhost dojezdu (1/s): vyšší = čára se drží těsněji u posunu. */
const STIFFNESS = 12;
/** Maximální výška a délka jednoho úseku (px). */
const CHUNK_H = 220;
const CHUNK_LEN = 420;

/** Plocha stránky a barva, kterou na ní křivka má. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
  color: string;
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
  pts: Pt[];
  stroke: number;
  /** plochy, které dohromady pokrývají celou trasu a nepřekrývají se */
  areas: Area[];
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

  function build({ pts: points, stroke, areas }: SplineGeometry) {
    chunks = [];
    const pts = sampleRoute(points);
    lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    ys = pts.map((p) => p.y);
    total = lens[lens.length - 1];
    const frag = document.createDocumentFragment();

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
      const d = 'M' + seg.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');
      const len = lens[end] - lens[start];
      const chunk: Chunk = { svgs: [], paths: [], from: lens[start], len, state: -1 };
      for (const a of areas) {
        const left = Math.max(box.left, a.left);
        const top = Math.max(box.top, a.top);
        const w = Math.min(box.right, a.right) - left;
        const h = Math.min(box.bottom, a.bottom) - top;
        if (w <= 0 || h <= 0) continue;
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', `${left} ${top} ${w} ${h}`);
        svg.setAttribute('width', String(w));
        svg.setAttribute('height', String(h));
        svg.style.left = `${left}px`;
        svg.style.top = `${top}px`;
        svg.style.visibility = 'hidden';
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', a.color);
        path.setAttribute('stroke-width', String(stroke));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('stroke-dasharray', `${len.toFixed(1)} ${(len + stroke * 4).toFixed(1)}`);
        svg.append(path);
        frag.append(svg);
        chunk.svgs.push(svg);
        chunk.paths.push(path);
      }
      chunks.push(chunk);
      start = end;
    }
    container.replaceChildren(frag);
    // vrstva končí s křivkou, nezasahuje nad 3D scény níž na stránce
    container.style.height = `${Math.ceil(ys[ys.length - 1] + stroke)}px`;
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
    const progress = total ? Math.round((drawn / total) * 1000) / 1000 : 0;
    if (progress !== lastProgress) {
      lastProgress = progress;
      container.dataset.progress = String(progress);
    }
  }

  return {
    build,
    /** Jeden snímek: cíl podle scrollY, plynulý dojezd. Vrací true, když ještě nedojelo. */
    frame(scrollY: number, vh: number, originTop: number, now: number, instant = false) {
      const target = lengthAt(scrollY + vh * SPLINE_TIP - originTop);
      // po klidu začíná krok jedním snímkem, ne celou dobou stání
      const dt = lastTime ? Math.min(0.064, Math.max(0, (now - lastTime) / 1000)) : 1 / 60;
      const gap = drawn - target;
      const push = (speed + STIFFNESS * gap) * dt;
      const decay = Math.exp(-STIFFNESS * dt);
      const next = target + (gap + push) * decay;
      speed = (speed - STIFFNESS * push) * decay;
      const done = instant || (Math.abs(next - target) < 0.5 && Math.abs(speed) < 5);
      drawn = done ? target : Math.min(total, Math.max(0, next));
      if (done) speed = 0;
      lastTime = done ? 0 : now;
      paint();
      return !done;
    },
    clear() {
      container.replaceChildren();
      chunks = [];
      drawn = speed = lastTime = 0;
      delete container.dataset.progress;
    },
  };
}
