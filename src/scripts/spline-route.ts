/**
 * Trasa křivky na úvodní stránce: kudy vede přes video a práce k tlačítku „Další projekty“.
 * Tady se mění její tvar (návod v docs/animace.md, „Tvar křivky“). Jen výpočet, bez DOM:
 * rozměry dodá scroll-fx.ts, kreslení je ve spline.ts.
 *
 * Pravidla:
 * - Přes názvy a obrázky smí, přes větu, štítky a odkaz ne: v jejich výšce drží volný pruh vedle nich.
 * - Mezi dvěma body je oblouk se spojitou křivostí (`ease` má na koncích nulový sklon i křivost)
 *   a nikdy nepřekročí polohu svých konců. Když tedy oba konce leží ve volném pruhu, leží v něm i oblouk.
 * - Jde pořád dolů, takže každé výšce stránky odpovídá právě jedno místo na křivce.
 */

/** Kolik px do strany smí oblouk udělat na 1 px dolů (mezi dvěma body). Menší = klidnější oblouky. */
const LEAN = 1.2;
/** Nejmenší poloměr oblouku (podíl šířky). Větší = na krátkém úseku se čára méně vychýlí. */
const RADIUS = 0.08;
/** Jak blízko k okraji obrazovky smí velký oblouk (podíl šířky). */
const EDGE = 0.12;
/** Odstup od pravého okraje plochy (podíl šířky), když je vedle textu dost místa. */
const INSET = 0.05;
/** Volný pruh užší než tento podíl šířky: oblouk se vyklene nad textem na druhou stranu. */
const NARROW = 0.2;
/** Na kratším úseku (px na výšku) se strana nemění. */
const SHORT = 140;
/** Mezera mezi čarou a textem (px). */
const GAP = 8;
/** Kde křivka začíná: podíl šířky a výšky videa (vedle tlačítka Přehrát). */
const START = { x: 0.78, y: 0.35 };
/** Krok vzorkování (px délky). */
const STEP = 4;

export interface Pt {
  x: number;
  y: number;
}

/** Text, kterému se křivka vyhne, a pravý okraj plochy, na které leží. */
export interface Block {
  /** nejpravější bod textu */
  textRight: number;
  textTop: number;
  textBottom: number;
  right: number;
}

export interface Layout {
  width: number;
  /** tloušťka čáry */
  stroke: number;
  video: { top: number; height: number };
  /** texty pod videem */
  caption: Block;
  /** řádky prací: jedna práce, nebo dvojice vedle sebe (zleva) */
  rows: Block[][];
  /** tlačítko na konci */
  end: { right: number; middle: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Body, kterými křivka projde (v každém jde svisle dolů). */
export function routePoints({ width: W, stroke, video, caption, rows, end }: Layout): Pt[] {
  const gap = stroke / 2 + GAP;
  const pts: Pt[] = [{ x: W * START.x, y: video.top + video.height * START.y }];
  const last = () => pts[pts.length - 1];
  /** Další bod ve výšce y mezi lo a hi, co nejblíž k `goal`, ale ne prudčeji než LEAN a RADIUS. */
  const go = (y: number, lo: number, hi: number, goal: number) => {
    const dy = y - last().y;
    // u `ease` je nejmenší poloměr zhruba dy² / (5,3 · dx)
    const reach = Math.min(LEAN * dy, dy ** 2 / (5.3 * RADIUS * W));
    pts.push({ x: clamp(clamp(goal, last().x - reach, last().x + reach), lo, hi), y });
  };
  /** Volný pruh vpravo od textu. */
  const lane = (b: Block) => {
    const lo = Math.min(b.textRight + gap, b.right - stroke / 2 - 2);
    return { lo, hi: Math.max(lo, b.right - W * INSET) };
  };

  // vedle textů pod videem
  const side = lane(caption);
  go(caption.textTop - gap, side.lo, side.hi, side.hi);
  go(caption.textBottom + gap, side.lo, side.hi, side.hi);

  let toRight = true;
  let pairs = 0;
  for (const row of rows) {
    // dvojice: jednou dolů levou polovinou, příště pravou
    const block = row.length > 1 ? row[pairs++ % row.length] : row[0];
    const { lo, hi } = lane(block);
    const top = Math.min(...row.map((b) => b.textTop)) - gap;
    const bottom = Math.max(...row.map((b) => b.textBottom)) + gap;
    if (hi - lo < W * NARROW) {
      // úzký pruh (telefon): velký oblouk přes název a obrázek na druhou stranu a zpátky
      const x = (lo + hi) / 2;
      if (Math.abs(last().x - x) < W * 0.4) {
        const far = x > W / 2 ? W * EDGE : W * (1 - EDGE);
        go((last().y + top) / 2, W * EDGE, W * (1 - EDGE), far);
      }
      go(top, lo, hi, x);
      go(bottom, lo, hi, x);
      toRight = x > W / 2;
    } else {
      // vedle textu je velký obrázek: ze strany na stranu
      for (const y of [top, bottom]) {
        const long = y - last().y >= SHORT;
        if (long) toRight = !toRight;
        go(y, lo, hi, long ? (toRight ? hi : lo) : last().x);
      }
    }
  }

  // konec vedle tlačítka
  const x = end.right + Math.max(24, W * 0.04);
  go(end.middle, Math.min(x, W - gap), W - gap, x);
  return pts;
}

/** Průběh mezi dvěma body: 0 → 1 s nulovým sklonem i křivostí na obou koncích. */
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Body → hladká čára, vzorky po STEP px. */
export function sampleRoute(points: Pt[]): Pt[] {
  const out: Pt[] = [points[0]];
  let acc = 0;
  let prev = points[0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const n = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = 1; k <= n; k++) {
      const p = { x: a.x + (b.x - a.x) * ease(k / n), y: a.y + ((b.y - a.y) * k) / n };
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
