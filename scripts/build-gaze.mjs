/**
 * Ze složky PNG (render z Unrealu) vyrobí atlasy a manifest pro portrét, který se dívá
 * na návštěvníka (src/components/GazePortrait.astro). Návod: docs/metahuman-pohled.md.
 *
 *   npm run build:gaze -- "D:/render/gaze"
 *   npm run build:gaze -- "D:/render/gaze" --cols 9 --rows 5 --bg "#191D28"
 *
 * Pořadí snímků podle čísla na konci názvu (gaze.0000.png, gaze.0001.png…):
 *   nejdřív mřížka po řádcích (vlevo nahoře → vpravo dole, z pohledu návštěvníka),
 *   pak 3 až `cols` snímků mrknutí při pohledu vpřed.
 * --step 10: na každou polohu připadá 10 snímků (pohled se stihne usadit), bere se poslední.
 * Výstup (public/gaze/): gaze-l.webp, gaze-s.webp, gaze-poster.webp, manifest.json.
 * Kvalita se sama sníží, aby se vše vešlo do 1,5 MB.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const KB = 1024;
/** Atlas do 4096 px na stranu, aby se vešel do jedné textury i na telefonu. */
const MAX_SIDE = 4096;
const VARIANTS = [
  { name: 'gaze-l.webp', width: 448, height: 560, budget: 1050 * KB },
  { name: 'gaze-s.webp', width: 320, height: 400, budget: 380 * KB },
];
const POSTER = { name: 'gaze-poster.webp', width: 672, height: 840, budget: 70 * KB };
const QUALITIES = [84, 78, 72, 66, 60, 54, 48, 40];

function fail(message) {
  console.error(`build:gaze – ${message}`);
  process.exit(1);
}

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    cols: { type: 'string', default: '9' },
    rows: { type: 'string', default: '5' },
    step: { type: 'string', default: '1' },
    bg: { type: 'string', default: '#191D28' },
    out: { type: 'string', default: 'public/gaze' },
  },
});
if (!positionals[0]) fail('chybí složka s PNG: npm run build:gaze -- "D:/render/gaze"');
const source = resolve(positionals[0]);
const cols = Number(opt.cols);
const rows = Number(opt.rows);
for (const [name, n] of [['cols', cols], ['rows', rows]]) {
  if (!Number.isInteger(n) || n < 3 || n % 2 === 0) fail(`--${name} musí být liché číslo od 3 (prostřední snímek = pohled vpřed)`);
}

const every = Number(opt.step);
if (!Number.isInteger(every) || every < 1) fail('--step musí být celé číslo od 1');

/* ---------- vstup: číslo na konci názvu, bez mezer a dvojic ---------- */
const rendered = readdirSync(source)
  .filter((f) => /\.png$/i.test(f))
  .map((f) => ({ file: join(source, f), name: f, n: Number(f.match(/(\d+)\.png$/i)?.[1] ?? NaN) }))
  .sort((a, b) => a.n - b.n);
const unnumbered = rendered.find((f) => Number.isNaN(f.n));
if (unnumbered) fail(`soubor ${unnumbered.name} nemá na konci číslo snímku`);
rendered.forEach((f, i) => {
  if (i && f.n !== rendered[i - 1].n + 1) fail(`mezi ${rendered[i - 1].name} a ${f.name} chybí nebo se opakuje snímek`);
});
if (rendered.length % every) fail(`${rendered.length} PNG nejde rozdělit po ${every} (--step)`);
const frames = rendered.filter((_, i) => (i + 1) % every === 0);
const grid = cols * rows;
const blinkCount = frames.length - grid;
if (blinkCount < 3 || blinkCount > cols) {
  fail(`ve složce je ${frames.length} poloh; čekám ${grid} pohledů (${cols} × ${rows}) a 3 až ${cols} snímků mrknutí`);
}

const metas = await Promise.all(frames.map((f) => sharp(f.file).metadata()));
const { width: w0, height: h0 } = metas[0];
metas.forEach((m, i) => {
  if (m.width !== w0 || m.height !== h0) fail(`${frames[i].name} má ${m.width} × ${m.height}, ostatní ${w0} × ${h0}`);
});
if (Math.abs(w0 / h0 - 4 / 5) > 0.01) console.warn(`! poměr stran ${w0} × ${h0} není 4 : 5, snímky se oříznou na střed`);
if (w0 < VARIANTS[0].width) console.warn(`! snímky jsou menší než ${VARIANTS[0].width} px, atlas bude neostrý`);

/** Zmenšený snímek na barvě pozadí stránky (alfa se vyplní). */
const pixels = (file, width, height) =>
  sharp(file)
    .resize(width, height, { fit: 'cover', kernel: 'lanczos3' })
    .flatten({ background: opt.bg })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer();

/* ---------- pohnula se kamera nebo světlo? horní pruh (pozadí) musí být všude stejný ---------- */
const CHECK = { width: 64, height: 80, lines: 4 };
const strips = await Promise.all(
  frames.map(async (f) => (await pixels(f.file, CHECK.width, CHECK.height)).subarray(0, CHECK.width * CHECK.lines * 3)),
);
const reference = strips[(grid - 1) / 2];
strips.forEach((s, i) => {
  const diff = s.reduce((sum, v, k) => sum + Math.abs(v - reference[k]), 0) / s.length;
  if (diff > 6) console.warn(`! ${frames[i].name}: pozadí nahoře se liší od pohledu vpřed (${diff.toFixed(1)}) – nepohnula se kamera nebo světlo?`);
});

/** WebP v nejlepší kvalitě, která se vejde do limitu. */
async function encode(image, budget, name) {
  let out;
  for (const quality of QUALITIES) {
    out = await image.clone().webp({ quality, effort: 4, smartSubsample: true }).toBuffer();
    if (out.length <= budget) return { out, quality };
  }
  return fail(`${name} se nevejde do ${Math.round(budget / KB)} kB (vychází ${Math.round(out.length / KB)} kB); zkuste čistší pozadí nebo méně šumu v renderu`);
}

const outDir = resolve(opt.out);
mkdirSync(outDir, { recursive: true });
const hash = createHash('sha256');
let total = 0;
function save(name, { out, quality }) {
  writeFileSync(join(outDir, name), out);
  hash.update(out);
  total += out.length;
  console.log(`${name}: ${Math.round(out.length / KB)} kB, kvalita ${quality}`);
}

const sheetRows = rows + 1; // poslední řádek = mrknutí
for (const { name, width, height, budget } of VARIANTS) {
  const sheet = { width: cols * width, height: sheetRows * height };
  if (Math.max(sheet.width, sheet.height) > MAX_SIDE) fail(`atlas ${sheet.width} × ${sheet.height} px je větší než ${MAX_SIDE} px, zmenšete mřížku`);
  const tiles = await Promise.all(
    frames.map(async (f, i) => ({
      input: await pixels(f.file, width, height),
      raw: { width, height, channels: 3 },
      left: (i % cols) * width,
      top: Math.floor(i / cols) * height,
    })),
  );
  const raw = await sharp({ create: { ...sheet, channels: 3, background: opt.bg } })
    .composite(tiles)
    .removeAlpha()
    .raw()
    .toBuffer();
  save(name, await encode(sharp(raw, { raw: { ...sheet, channels: 3 } }), budget, name));
}
const poster = await pixels(frames[(grid - 1) / 2].file, POSTER.width, POSTER.height);
save(
  POSTER.name,
  await encode(sharp(poster, { raw: { width: POSTER.width, height: POSTER.height, channels: 3 } }), POSTER.budget, POSTER.name),
);

const manifest = {
  hash: hash.digest('hex').slice(0, 10),
  cols,
  rows,
  sheetCols: cols,
  blink: Array.from({ length: blinkCount }, (_, i) => grid + i),
  poster: { src: POSTER.name, width: POSTER.width, height: POSTER.height },
  atlases: VARIANTS.map(({ name, width, height }) => ({ src: name, width, height })),
};
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`hotovo: ${outDir}\n${cols} × ${rows} pohledů + ${blinkCount} snímků mrknutí, celkem ${Math.round(total / KB)} kB`);
