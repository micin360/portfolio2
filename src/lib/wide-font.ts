/**
 * Obří nadpisy: šířka textu v nejširším a nejtučnějším řezu písma Roboto Flex Wide
 * (src/assets/fonts/roboto-flex-cs-wdth.woff2, wdth 151, wght 900) a rozdělení na řádky.
 * Velikost písma se z ní dopočítá v CSS (.big v global.css), takže se nadpis vejde na každý displej.
 */

/** Šířky znaků v em, načtené ze souboru písma (tabulky hmtx a HVAR). */
const ADVANCES: [number, string][] = [
  [0.25, " "],
  [0.3, "l"],
  [0.301, "ií"],
  [0.316, "j"],
  [0.33, ",’"],
  [0.337, "IÍ"],
  [0.346, "-"],
  [0.348, "."],
  [0.349, "/"],
  [0.352, ":;"],
  [0.364, "!"],
  [0.389, "f"],
  [0.392, "()"],
  [0.414, "t"],
  [0.427, "rř"],
  [0.559, "–"],
  [0.6, "zž"],
  [0.603, "?v"],
  [0.611, "yý"],
  [0.612, "x"],
  [0.613, "L"],
  [0.622, "0123456789"],
  [0.624, "ť"],
  [0.638, "sš"],
  [0.643, "+"],
  [0.65, "F"],
  [0.651, "ZŽ"],
  [0.657, "k"],
  [0.663, "J"],
  [0.669, "cč"],
  [0.671, "EÉĚ"],
  [0.677, "eéě"],
  [0.685, "TŤ"],
  [0.692, "aá"],
  [0.699, "hnuňúů"],
  [0.717, "X"],
  [0.72, "bdgpqď"],
  [0.721, "oó"],
  [0.722, "SŠ"],
  [0.725, "P"],
  [0.742, "RŘ"],
  [0.743, "V"],
  [0.745, "B"],
  [0.748, "AÁ"],
  [0.751, "KYÝ"],
  [0.778, "&CČ"],
  [0.79, "UÚŮ"],
  [0.795, "G"],
  [0.796, "DĎ"],
  [0.8, "NŇ"],
  [0.831, "H"],
  [0.835, "Q"],
  [0.836, "OÓ"],
  [0.955, "w"],
  [1.032, "M"],
  [1.058, "W"],
  [1.092, "m"],
  // šipka v písmu není, kreslí ji systémové písmo: šířka s rezervou
  [1.1, "→"],
  [1.239, "@"],
];
/** letter-spacing třídy .big */
const TRACKING = -0.02;
/** Rezerva na zaokrouhlení (u malých velikostí až 2 %). */
const SAFETY = 1.024;

/** Kam až sahá kresba znaku v em: nad účaří a pod něj (změřeno z obrysů písma). */
const INK: [number, number, string][] = [
  [0, 0, ' '],
  [0.18, 0.17, ','],
  [0.2, 0.01, '.'],
  [0.38, 0, '-–'],
  [0.52, 0.01, 'uvwxz'],
  [0.53, 0.02, 'aceomnrs'],
  [0.53, 0.21, 'gpqy'],
  [0.54, 0.17, ':;'],
  [0.61, 0, '+'],
  [0.64, 0.01, 't'],
  [0.71, 0, '’47ABDEFHIKLMNPRTVWXYZ→'],
  [0.71, 0.06, '/'],
  [0.72, 0.21, '()'],
  [0.73, 0.01, '!?01235689&CGOSUJ'],
  [0.73, 0.15, 'Q'],
  [0.73, 0.22, '@'],
  [0.74, 0.21, 'j'],
  [0.76, 0.01, 'bdfhiklťď'],
  [0.79, 0.02, 'ňřžčšě'],
  [0.83, 0.02, 'íáóúé'],
  [0.83, 0.21, 'ý'],
  [0.85, 0.01, 'ů'],
  [0.99, 0.01, 'ĎĚŇŘŤŽČŠ'],
  [1.04, 0.01, 'ÁÉÍÝÓÚŮ'],
];
/** Nejmenší svislá mezera mezi kresbou dvou řádků a vodorovný přesah, od kterého se znaky potkávají (em). */
const INK_GAP = 0.07;
const INK_SIDE = 0.12;

const inks = new Map(INK.flatMap(([top, depth, chars]) => [...chars].map((c) => [c, { top, depth }] as const)));

const widths = new Map(ADVANCES.flatMap(([w, chars]) => [...chars].map((c) => [c, w] as const)));

/** Šířka textu v em. Znak, který v písmu není, zastaví build (jinak by se vykreslil jiným řezem). */
export function emWidth(text: string): number {
  let sum = 0;
  for (const c of text) {
    const w = widths.get(c);
    if (w === undefined) throw new Error(`Písmo obřích nadpisů nemá znak „${c}“ (${text})`);
    sum += w + TRACKING;
  }
  return sum * SAFETY;
}

/** Slova; jednopísmenné předložky a spojky zůstanou u dalšího slova. */
function words(text: string): string[] {
  const out: string[] = [];
  let glue = '';
  for (const w of text.trim().split(/\s+/)) {
    if (w.length === 1 && /\p{L}/u.test(w)) glue += `${w} `;
    else {
      out.push(glue + w);
      glue = '';
    }
  }
  if (glue) out.push(glue.trim());
  return out;
}

const widest = (lines: string[]) => Math.max(...lines.map(emWidth));

/** Rozdělí slova nejvýš na `max` řádků tak, aby byl nejširší řádek co nejužší. */
function split(parts: string[], max: number): string[] {
  let best = [parts.join(' ')];
  if (max > 1) {
    for (let i = 1; i < parts.length; i++) {
      const next = [parts.slice(0, i).join(' '), ...split(parts.slice(i), max - 1)];
      if (widest(next) < widest(best) - 0.01) best = next;
    }
  }
  return best;
}

/** Kresba znaků na řádku: vodorovný rozsah, výška nad účařím a hloubka pod ním (em). */
function inkOf(line: string) {
  let x = 0;
  return [...line].flatMap((c) => {
    const ink = inks.get(c);
    if (!ink) throw new Error(`Znak „${c}“ nemá výšku v tabulce INK (${line})`);
    const left = x;
    x += (widths.get(c) ?? 0) + TRACKING;
    return c === ' ' ? [] : [{ left, right: x, ...ink }];
  });
}

/** Nejmenší rozteč řádků (em), při které se dotahy, háčky a čárky sousedních řádků nedotknou. Jeden řádek = 0. */
export function linePitch(lines: string[]): number {
  const rows = lines.map(inkOf);
  let pitch = 0;
  for (let i = 1; i < rows.length; i++)
    for (const a of rows[i - 1])
      for (const b of rows[i])
        if (a.left < b.right + INK_SIDE && b.left < a.right + INK_SIDE) pitch = Math.max(pitch, a.depth + b.top + INK_GAP);
  return pitch;
}

export interface BigLines {
  /** nejvýš 2 řádky (dvojice, počítač); uvnitř kratší řádky pro telefon */
  rows: string[][];
  /** šířka nejdelšího řádku v em: telefon (až 3 řádky), nejvýš 2 řádky, vše na jednom řádku */
  em3: number;
  em2: number;
  em1: number;
  /** rozteč řádků, při které se písmena nedotýkají: telefon (až 3 řádky), nejvýš 2 řádky */
  lh3: number;
  lh2: number;
  /** výška kresby prvního řádku nad účařím (háčky a čárky nad velkými písmeny) */
  top: number;
}

/** Rozdělení nadpisu, na telefonu nejvýš na `max` řádků. Hotové řádky (pole polí) jen změří. */
export function bigLines(title: string | string[][], max = 3): BigLines {
  let rows: string[][];
  if (typeof title === 'string') {
    const short = split(words(title), max);
    // dva řádky vzniknou spojením sousedních krátkých, aby šly přepínat jen v CSS
    rows = [short];
    for (let i = 1; i < short.length; i++) {
      const two = [short.slice(0, i), short.slice(i)];
      if (widest(two.map((r) => r.join(' '))) < widest(rows.map((r) => r.join(' ')))) rows = two;
    }
  } else rows = title;
  const joined = rows.map((r) => r.join(' '));
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    rows,
    em3: round(widest(rows.flat())),
    em2: round(widest(joined)),
    em1: round(emWidth(joined.join(' '))),
    lh3: round(linePitch(rows.flat())),
    lh2: round(linePitch(joined)),
    top: Math.max(...inkOf(joined[0]).map((c) => c.top)),
  };
}
