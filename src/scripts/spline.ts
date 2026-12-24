/**
 * Křivka (spline), která se s posunem stránky postupně vykresluje a při posunu zpět mizí.
 * Vede přes #ukazka → #prace za obsahem: barevné plochy prací ji zakrývají, texty míjí a kdyby
 * se s nimi přece potkala, maska ji pod nimi schová (--spline-dim). Trasu počítá scroll-fx.ts
 * z rozvržení stránky.
 *
 * Technika (docs/animace.md, výjimka „čára při posunu“):
 * - Křivka se jednou (při startu a změně velikosti / jazyka) navzorkuje na lomenou čáru
 *   a rozdělí na krátké úseky (nejvýš ~220 px na výšku). Každý úsek je samostatné malé
 *   <svg> s vlastním `stroke-dashoffset`. Při posunu se mění jen úsek, ve kterém je hrot
 *   (a úseky, které hrot právě přejel) → prohlížeč překresluje jen malou plochu kolem hrotu,
 *   ne celé velké SVG. Hotové úseky se už nepřekreslují.
 * - Hrot drží výšku SPLINE_TIP obrazovky; poloha se počítá jen ze scrollY (binární hledání
 *   v předpočítaných výškách bodů), rozvržení se při posunu nečte.
 * - Lehký dojezd: vykreslená délka se ke své cílové hodnotě přibližuje po snímcích
 *   (tlumení), jen dokud se k ní nedostane – žádná vlastní animace nezávislá na posunu.
 * - prefers-reduced-motion a bez JS: křivka se neukazuje (viz docs/animace.md).
 */

const NS = 'http://www.w3.org/2000/svg';
/** Výška hrotu jako část výšky viewportu. */
const SPLINE_TIP = 0.62;
/** Tlumení dojezdu (část zbývající vzdálenosti za snímek). */
const EASE = 0.28;
/** Maximální výška a délka jednoho úseku (px). */
const CHUNK_H = 220;
const CHUNK_LEN = 420;
/** Krok vzorkování křivky (px délky). */
const STEP = 6;

interface Pt {
  x: number;
  y: number;
}

interface Chunk {
  el: SVGSVGElement;
  paths: SVGPathElement[];
  from: number;
  len: number;
  /** poslední zapsaný stav: -1 skryto, Infinity celé, jinak vykreslená délka */
  state: number;
}

export interface SplineGeometry {
  pts: Pt[];
  width: number;
  stroke: number;
  /** obdélníky textu (souřadnice vůči kontejneru), pod nimi se čára ztlumí */
  text: { x: number; y: number; w: number; h: number }[];
}

/** Catmull-Rom přes body → hustě navzorkovaná lomená čára po STEP px. */
export function sampleSpline(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  const p = [points[0], ...points, points[points.length - 1]];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const n = Math.max(8, Math.ceil(chord / 3));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(points[points.length - 1]);
  // převzorkovat po stejné délce
  const res: Pt[] = [out[0]];
  let acc = 0;
  for (let i = 1; i < out.length; i++) {
    acc += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
    if (acc >= STEP || i === out.length - 1) {
      res.push(out[i]);
      acc = 0;
    }
  }
  return res;
}

/** Barva podél křivky: hlavní modrá, v poslední třetině přechod do akcentu. */
function colorAt(t: number, from: number[], to: number[]) {
  const k = Math.min(1, Math.max(0, (t - 0.66) / 0.34));
  const c = from.map((v, i) => Math.round(v + (to[i] - v) * k));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

const hex = (h: string) => {
  const m = h.trim().replace('#', '');
  return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16));
};

export function createSpline(container: HTMLElement) {
  let chunks: Chunk[] = [];
  let ys: number[] = []; // kumulativní maximum výšky bodu (monotónní kvůli hledání)
  let lens: number[] = [];
  let total = 0;
  let drawn = 0;
  let lastProgress = -1;
  let uid = 0;

  function build(g: SplineGeometry) {
    container.replaceChildren();
    chunks = [];
    const pts = sampleSpline(g.pts);
    lens = [0];
    ys = [pts[0].y];
    for (let i = 1; i < pts.length; i++) {
      lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      ys.push(Math.max(ys[i - 1], pts[i].y));
    }
    total = lens[lens.length - 1];
    const cs = getComputedStyle(document.documentElement);
    const from = hex(cs.getPropertyValue('--color-primary') || '#009aff');
    const to = hex(cs.getPropertyValue('--color-accent') || '#ff005b');
    const dim = parseFloat(cs.getPropertyValue('--spline-dim')) || 0;
    const pad = g.stroke;
    const frag = document.createDocumentFragment();

    let start = 0;
    while (start < pts.length - 1) {
      let end = start + 1;
      let minY = pts[start].y;
      let maxY = minY;
      while (end < pts.length - 1) {
        const y = pts[end + 1].y;
        const nMin = Math.min(minY, y);
        const nMax = Math.max(maxY, y);
        if (nMax - nMin > CHUNK_H || lens[end + 1] - lens[start] > CHUNK_LEN) break;
        minY = nMin;
        maxY = nMax;
        end++;
      }
      const seg = pts.slice(start, end + 1);
      const xs = seg.map((p) => p.x);
      const box = {
        x: Math.max(0, Math.min(...xs) - pad),
        y: Math.min(...seg.map((p) => p.y)) - pad,
        w: 0,
        h: 0,
      };
      box.w = Math.min(g.width, Math.max(...xs) + pad) - box.x;
      box.h = Math.max(...seg.map((p) => p.y)) + pad - box.y;
      const id = `spl${++uid}`;
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
      svg.setAttribute('width', String(box.w));
      svg.setAttribute('height', String(box.h));
      svg.style.left = `${box.x}px`;
      svg.style.top = `${box.y}px`;
      const d = 'M' + seg.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L');
      const len = lens[end] - lens[start];
      // barevný přechod po délce celé křivky (navazuje mezi úseky)
      const grad = document.createElementNS(NS, 'linearGradient');
      grad.id = `${id}g`;
      grad.setAttribute('gradientUnits', 'userSpaceOnUse');
      const a = seg[0];
      const b = seg[seg.length - 1];
      grad.setAttribute('x1', String(a.x));
      grad.setAttribute('y1', String(a.y));
      grad.setAttribute('x2', String(b.x === a.x && b.y === a.y ? b.x + 1 : b.x));
      grad.setAttribute('y2', String(b.y));
      for (const [off, at] of [
        ['0', lens[start] / total],
        ['1', lens[end] / total],
      ] as const) {
        const s = document.createElementNS(NS, 'stop');
        s.setAttribute('offset', off);
        s.setAttribute('stop-color', colorAt(at, from, to));
        grad.append(s);
      }
      // maska: pod textem plná čára chybí (zůstane jen ztlumená kopie) → kontrast textu
      const mask = document.createElementNS(NS, 'mask');
      mask.id = `${id}m`;
      mask.setAttribute('maskUnits', 'userSpaceOnUse');
      mask.setAttribute('x', String(box.x));
      mask.setAttribute('y', String(box.y));
      mask.setAttribute('width', String(box.w));
      mask.setAttribute('height', String(box.h));
      const bg = document.createElementNS(NS, 'rect');
      bg.setAttribute('x', String(box.x));
      bg.setAttribute('y', String(box.y));
      bg.setAttribute('width', String(box.w));
      bg.setAttribute('height', String(box.h));
      bg.setAttribute('fill', 'white');
      mask.append(bg);
      for (const t of g.text) {
        if (t.x > box.x + box.w || t.x + t.w < box.x || t.y > box.y + box.h || t.y + t.h < box.y) continue;
        const r = document.createElementNS(NS, 'rect');
        r.setAttribute('x', String(t.x));
        r.setAttribute('y', String(t.y));
        r.setAttribute('width', String(t.w));
        r.setAttribute('height', String(t.h));
        r.setAttribute('fill', 'black');
        mask.append(r);
      }
      const defs = document.createElementNS(NS, 'defs');
      defs.append(grad, mask);
      const mk = (opacity: number, masked: boolean) => {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', `url(#${id}g)`);
        p.setAttribute('stroke-width', String(g.stroke));
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
        p.setAttribute('stroke-dasharray', `${len.toFixed(1)} ${(len + g.stroke * 4).toFixed(1)}`);
        if (opacity < 1) p.setAttribute('opacity', String(opacity));
        if (masked) p.setAttribute('mask', `url(#${id}m)`);
        return p;
      };
      const paths = dim ? [mk(dim, false), mk(1, true)] : [mk(1, true)];
      svg.append(defs, ...paths);
      svg.style.visibility = 'hidden';
      frag.append(svg);
      chunks.push({ el: svg, paths, from: lens[start], len, state: -1 });
      start = end;
    }
    container.append(frag);
    // začátek a konec křivky (svisle, vůči kontejneru) – kontrola přepočtu v testech
    container.dataset.from = String(Math.round(g.pts[0].y));
    container.dataset.to = String(Math.round(g.pts[g.pts.length - 1].y));
    lastProgress = -1;
    for (const c of chunks) c.state = -1;
    paint(drawn, true);
  }

  /** Délka křivky, kde je výška y (hrot) – binární hledání v monotónních výškách. */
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
  function paint(d: number, force = false) {
    for (const c of chunks) {
      const s = d <= c.from ? -1 : d >= c.from + c.len ? Infinity : d - c.from;
      if (!force && s === c.state) continue;
      const wasHidden = c.state === -1;
      c.state = s;
      if (s === -1) {
        c.el.style.visibility = 'hidden';
        continue;
      }
      const off = s === Infinity ? 0 : c.len - s;
      for (const p of c.paths) p.style.strokeDashoffset = off.toFixed(1);
      if (wasHidden || force) c.el.style.visibility = '';
    }
    const progress = total ? Math.round((d / total) * 1000) / 1000 : 0;
    if (progress !== lastProgress) {
      lastProgress = progress;
      container.dataset.progress = String(progress);
    }
  }

  return {
    build,
    /** Jeden snímek: cíl podle scrollY, lehký dojezd. Vrací true, když ještě nedojelo. */
    frame(scrollY: number, vh: number, originTop: number, instant = false) {
      const target = lengthAt(scrollY + vh * SPLINE_TIP - originTop);
      const diff = target - drawn;
      drawn = instant || Math.abs(diff) < 0.5 ? target : drawn + diff * EASE;
      paint(drawn);
      return drawn !== target;
    },
    clear() {
      container.replaceChildren();
      chunks = [];
      drawn = 0;
      delete container.dataset.progress;
    },
  };
}
