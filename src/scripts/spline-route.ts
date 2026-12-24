/**
 * Trasa křivky přes celou úvodní stránku: od horního okraje do 3D scény v kontaktu.
 * Tady se mění její tvar (návod v docs/animace.md, „Tvar křivky“). Jen výpočet, bez DOM:
 * rozměry dodá scroll-fx.ts, kreslení je ve spline.ts.
 *
 * Jak vzniká:
 * 1. Stránka se rozdělí na vodorovné pásy podle toho, co v nich překáží (drobný text, štítky, tlačítka,
 *    obličej). Obří nadpisy a obrázky nepřekáží. V každém pásu tak zbydou volné svislé pruhy.
 * 2. Na hranicích pásů se vyberou body, kterými křivka projde. Každý úsek leží celý v jednom volném pruhu
 *    a ze všech možností vyhraje nejnižší součet cen (`price`): velké klidné oblouky, žádné dlouhé rovné svislice.
 * 3. Mezi body je polynom se spojitou křivostí, který nikdy nepřekročí polohu svých konců.
 * Křivka jde pořád dolů, takže každé výšce stránky odpovídá právě jedno místo na ní.
 */

/** Kolik px do strany smí oblouk udělat na 1 px dolů, než začne být drahý. Menší = klidnější. */
const LEAN = 1.2;
/** Nejmenší poloměr oblouku, o který trasa stojí (podíl šířky). Větší = širší oblouky. */
const RADIUS = 0.08;
/** Jak moc se má křivka vlnit: kolik z volné šířky zabere jeden oblouk. */
const SWAY = 0.55;
/** Výška jednoho oblouku (px) podle šířky obrazovky. */
const arcHeight = (W: number) => Math.min(560, Math.max(200, 130 + W * 0.3));
/** Blíž k okraji obrazovky jen tam, kde to jinak nejde (podíl šířky). */
const EDGE = 0.12;
/** Mezera mezi čarou a textem (px). */
const GAP = 8;
/** Krok vzorkování (px délky). */
const STEP = 4;

export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Layout {
  width: number;
  /** tloušťka čáry */
  stroke: number;
  /** čemu se křivka vyhne: prvek = jeho řádky (nebo celý obdélník) */
  solids: Rect[][];
  /** kde křivka končí; do strany se smí konec posunout o `slide` px, když by poslední oblouk vyšel ostrý */
  end: Pt & { slide: number };
}

/** Bod trasy: sklon a zakřivení (dx/dy, d²x/dy²), kterými jím křivka projde. */
export interface Knot extends Pt {
  slope: number;
  bend: number;
}

type Span = [number, number];
interface Band {
  top: number;
  bottom: number;
  free: Span[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Vodorovné pásy od začátku po konec a volné pruhy v nich. */
function bands({ width: W, stroke, solids, end }: Layout): Band[] {
  const gap = stroke / 2 + GAP;
  const edge = stroke / 2 + 2;
  const start = -stroke;
  const arc = arcHeight(W);
  const blocks = solids
    .filter((rects) => rects.length)
    .map((rects) => rects.map((r) => ({ left: r.left - gap, top: r.top - gap, right: r.right + gap, bottom: r.bottom + gap })))
    .map((rects) => ({ rects, top: Math.max(start, Math.min(...rects.map((r) => r.top))), bottom: Math.min(end.y, Math.max(...rects.map((r) => r.bottom))) }))
    .filter((b) => b.top < b.bottom)
    .sort((a, b) => a.top - b.top);

  // shluky textů těsně pod sebou
  const near = Math.max(36, W * 0.05);
  const groups: { top: number; bottom: number; cuts: number[] }[] = [];
  for (const b of blocks) {
    const g = groups[groups.length - 1];
    if (g && b.top < g.bottom + near) {
      g.bottom = Math.max(g.bottom, b.bottom);
      g.cuts.push(b.top, b.bottom);
    } else groups.push({ top: b.top, bottom: b.bottom, cuts: [b.top, b.bottom] });
  }

  // hranice pásů: okraje shluků, uvnitř vysokých shluků okraje prvků, dlouhé pásy rovnoměrně
  const cuts = [start];
  const to = (y: number) => {
    const from = cuts[cuts.length - 1];
    if (y - from < 1) return;
    const n = Math.max(1, Math.round((y - from) / arc - 0.1));
    for (let i = 1; i <= n; i++) cuts.push(from + ((y - from) * i) / n);
  };
  for (const g of groups) {
    to(g.top);
    for (const y of g.cuts.sort((a, b) => a - b)) if (y - cuts[cuts.length - 1] > arc * 0.45 && g.bottom - y > arc * 0.45) to(y);
    to(g.bottom);
  }
  to(end.y);

  const rects = blocks.flatMap((b) => b.rects);
  return cuts.slice(1).map((bottom, i) => {
    const top = cuts[i];
    let free: Span[] = [[edge, W - edge]];
    for (const r of rects) {
      if (r.bottom <= top + 0.5 || r.top >= bottom - 0.5) continue;
      free = free.flatMap(([a, b]): Span[] => (r.right <= a || r.left >= b ? [[a, b]] : ([[a, r.left], [r.right, b]] as Span[]).filter(([c, d]) => d >= c)));
    }
    // nemá nastat: text od okraje k okraji, zůstane jen kraj obrazovky
    return { top, bottom, free: free.length ? free : [[W - edge, W - edge]] };
  });
}

/** Cena úseku mezi dvěma body ve volném pruhu. Nižší = hezčí. */
function price(dx: number, h: number, [lo, hi]: Span, x: number, sameWay: boolean, W: number, arc: number) {
  const move = Math.abs(dx);
  const width = hi - lo;
  let cost = 0;
  // moc prudké nebo moc malé oblouky
  const tight = (move * 5.3 * RADIUS * W) / h ** 2;
  if (tight > 1) cost += Math.min(400, 8 * (tight - 1) ** 2);
  if (move / h > LEAN) cost += Math.min(400, 4 * (move / h - LEAN) ** 2);
  // rovná svislice
  const want = Math.min(Math.max(SWAY * width, Math.min(width, 24)), 0.75 * h);
  if (move < want) cost += 2 * (1 - move / want) ** 2 * Math.min(1, h / arc);
  // schody místo oblouků
  if (sameWay) cost += 0.25;
  // těsně u okraje obrazovky nebo u textu
  const side = Math.min(x, W - x);
  if (side < EDGE * W) cost += 0.4 * (1 - side / (EDGE * W));
  if (width > 0.2 * W) cost += 0.3 * Math.max(0, 1 - Math.min(x - lo, hi - x) / (0.03 * W));
  return cost;
}

/** Body, kterými křivka projde, shora dolů. */
export function routePoints(layout: Layout): Knot[] {
  const { width: W, stroke, end } = layout;
  const list = bands(layout);
  const arc = arcHeight(W);
  const edge = stroke / 2 + 2;
  const spanOf = (band: Band | undefined, x: number) => (!band ? 0 : band.free.findIndex(([a, b]) => x >= a - 0.01 && x <= b + 0.01));
  const grid = Array.from({ length: 17 }, (_, i) => edge + ((W - 2 * edge) * i) / 16);

  /** kde smí křivka skončit; dál od `end.x` je dražší */
  const ends = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(clamp(end.x + end.slide * k, edge, W - edge) * 2) / 2);

  // nejlevnější cesta přes hranice pásů; stav = bod a směr, kterým se do něj přišlo
  interface Node {
    x: number;
    cost: number;
    dir: number;
    prev: Node | null;
  }
  let nodes: Node[] = grid.filter((x) => spanOf(list[0], x) >= 0).map((x) => ({ x, cost: 0, dir: 0, prev: null }));
  list.forEach((band, i) => {
    const next = list[i + 1];
    const h = band.bottom - band.top;
    const own = [band, next].flatMap((b) => (b ? b.free.flatMap(([a, c]) => [a, c, (a + c) / 2]) : []));
    const all = [...new Set([...grid, ...own, ...(i === list.length - 2 ? ends : [])].map((x) => Math.round(x * 2) / 2))].concat(own);
    const both = all.filter((x) => spanOf(band, x) >= 0 && spanOf(next, x) >= 0);
    const last = ends.filter((x) => spanOf(band, x) >= 0);
    const inner = both.length ? both : own.filter((x) => spanOf(next, x) >= 0);
    const xs = next ? inner : last.length ? last : [clamp(end.x, edge, W - edge)];
    const from = nodes.map((n) => spanOf(band, n.x));
    const found = (strict: boolean) => {
      const out: Node[] = [];
      for (const x of xs) {
        const away = next ? 0 : 3 * ((x - end.x) / (end.slide || 1)) ** 2;
        const span = spanOf(band, x);
        const free = band.free[Math.max(0, span)];
        const best: (Node | undefined)[] = [];
        nodes.forEach((n, k) => {
          if (strict && (span < 0 || span !== from[k])) return;
          const dx = x - n.x;
          const still = Math.abs(dx) < 1;
          const dir = still ? n.dir : Math.sign(dx);
          const cost = n.cost + price(dx, h, free, x, !still && dir === n.dir, W, arc) + away;
          const old = best[dir + 1];
          if (!old) best[dir + 1] = { x, cost, dir, prev: n };
          else if (cost < old.cost) Object.assign(old, { cost, prev: n });
        });
        for (const b of best) if (b) out.push(b);
      }
      return out;
    };
    // druhý pokus nemá nastat: volné pruhy na sebe nenavazují
    const ok = found(true);
    nodes = ok.length ? ok : found(false);
  });
  const path: Pt[] = [];
  let y = list.length;
  for (let n: Node | null = nodes.reduce((a, b) => (b.cost < a.cost ? b : a)); n; n = n.prev) {
    path.unshift({ x: n.x, y: y ? list[y - 1].bottom : list[0].top });
    y--;
  }

  // v obratu má křivka svislou tečnu a kulatý vrchol, v pokračování stejným směrem jede dál bez zastavení
  return path.map((p, i) => {
    const [a, b] = [path[i - 1], path[i + 1]];
    if (!a || !b) return { ...p, slope: 0, bend: 0 };
    const [h1, h2, d1, d2] = [p.y - a.y, b.y - p.y, p.x - a.x, b.x - p.x];
    if (d1 * d2 > 0) return { ...p, slope: Math.sign(d1) * Math.min(Math.abs(d1) / h1, Math.abs(d2) / h2), bend: 0 };
    return { ...p, slope: 0, bend: Math.sign(d2 || -d1) * 5 * Math.min(Math.abs(d1) / h1 ** 2, Math.abs(d2) / h2 ** 2) };
  });
}

/** Poloha mezi dvěma body (t = 0–1): polynom 5. stupně podle sklonu a zakřivení na koncích. */
function between(a: Knot, b: Knot, t: number): number {
  const h = b.y - a.y;
  const u = 1 - t;
  const s = t ** 3 * (t * (t * 6 - 15) + 10);
  return (
    a.x +
    (b.x - a.x) * s +
    a.slope * h * (t - 6 * t ** 3 + 8 * t ** 4 - 3 * t ** 5) +
    b.slope * h * (-4 * t ** 3 + 7 * t ** 4 - 3 * t ** 5) +
    0.5 * h * h * (a.bend * t * t * u ** 3 + b.bend * u * u * t ** 3)
  );
}

/** Body → hladká čára, vzorky po STEP px. */
export function sampleRoute(knots: Knot[]): Pt[] {
  const out: Pt[] = [{ x: knots[0].x, y: knots[0].y }];
  let acc = 0;
  let prev: Pt = out[0];
  for (let i = 1; i < knots.length; i++) {
    const [a, b] = [knots[i - 1], knots[i]];
    const n = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    for (let k = 1; k <= n; k++) {
      const p = { x: between(a, b, k / n), y: a.y + ((b.y - a.y) * k) / n };
      acc += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
      if (acc >= STEP) {
        out.push(p);
        acc = 0;
      }
    }
  }
  if (acc) out.push(prev);
  return out;
}
