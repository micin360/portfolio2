/**
 * check:contrast – kontrast WCAG AA barev v src/styles/tokens.css.
 * Spouští se v `npm run check`, tedy v CI u každého PR.
 *
 *   npm run check:contrast
 *
 * Běžný text 4.5:1, velký text (≥ 24 px) a obrysy ovládacích prvků 3:1.
 * Dvojice odpovídají tomu, jak barvy používají komponenty.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contrast } from './contrast.mjs';

const css = readFileSync(fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)), 'utf8');
const colors = Object.fromEntries(
  [...css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]),
);

const TEXT = 4.5;
const LARGE = 3;
const UI = 3;
const SURFACES = ['bg', 'surface', 'surface-high'];
const pairs = [
  ...['text', 'text-2'].flatMap((fg) => SURFACES.map((bg) => [fg, bg, TEXT])),
  // barevný malý text jen na pozadí a kartách (na surface-high ne)
  ...['primary', 'accent-text'].flatMap((fg) => ['bg', 'surface'].map((bg) => [fg, bg, TEXT])),
  ...SURFACES.map((bg) => ['accent', bg, LARGE]),
  ...['bg', 'surface'].map((bg) => ['muted', bg, UI]),
  ['on-primary', 'primary', TEXT],
  ['on-accent', 'accent', LARGE],
];

// Křivka při posunu (src/scripts/spline.ts): pod textem jen ztlumená (--spline-dim) – text
// musí mít kontrast i nad touto směsí (modrá i akcent na pozadí stránky).
const dim = parseFloat(css.match(/--spline-dim:\s*([0-9.]+)/)?.[1] ?? 'NaN');
const mix = (fg, bg, a) => {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [f, b] = [h(fg), h(bg)];
  return '#' + f.map((v, i) => Math.round(v * a + b[i] * (1 - a)).toString(16).padStart(2, '0')).join('');
};
if (!Number.isFinite(dim)) {
  console.error('✗ chybí --spline-dim');
  process.exit(1);
}
for (const line of ['primary', 'accent']) {
  colors[`spline-${line}`] = mix(colors[line], colors.bg, dim);
  for (const fg of ['text', 'text-2']) pairs.push([fg, `spline-${line}`, TEXT]);
}

// Úvod: texty a zaměření („Dělám …“) na pozadí zesvětleného renderu dvojníka; jméno zasahuje
// i přes krk (#63381b v twin-render.webp × 1,75 = brightness v HomePage.astro). Skutečné
// vykreslení hlídá test „kontrast na barevných plochách“ v tests/home.spec.ts.
colors['hero-skin'] = '#ad622f';
pairs.push(['primary', 'hero', TEXT], ['text', 'hero', TEXT], ['text-2', 'hero', TEXT], ['text', 'hero-skin', LARGE]);

// Barvy prací (src/lib/work-colors.ts): písmo na ploše a obráceně na tlačítku a štítku.
const works = readFileSync(fileURLToPath(new URL('../src/lib/work-colors.ts', import.meta.url)), 'utf8');
const workColors = [...works.matchAll(/'?([\w-]+)'?: \{ bg: '(#[0-9a-f]{6})', ink: '(#[0-9a-f]{6})' \}/gi)];
if (workColors.length !== [...works.matchAll(/\{ bg: /g)].length || !workColors.length) {
  console.error('✗ work-colors.ts: barvy zapisujte jako { bg: \'#rrggbb\', ink: \'#rrggbb\' }');
  process.exit(1);
}
for (const [, slug, bg, ink] of workColors) {
  colors[`${slug}-bg`] = bg;
  colors[`${slug}-ink`] = ink;
  pairs.push([`${slug}-ink`, `${slug}-bg`, TEXT]);
}

// Kontakt: bílý text nad nejsilnějším místem modré záře (statický fallback v ModelSlot.astro
// 0,28; záře 3D scény je slabší, 0,2).
colors['scene-glow'] = mix(colors.primary, colors.surface, 0.28);
pairs.push(['text', 'scene-glow', TEXT]);

let failed = 0;
for (const [fg, bg, min] of pairs) {
  if (!colors[fg] || !colors[bg]) {
    console.error(`✗ chybí barva --color-${colors[fg] ? bg : fg}`);
    failed++;
    continue;
  }
  const c = contrast(colors[fg], colors[bg]);
  if (c < min) {
    console.error(`✗ ${fg} ${colors[fg]} na ${bg} ${colors[bg]} = ${c.toFixed(2)}:1 (potřeba ${min}:1)`);
    failed++;
  }
}
if (failed) {
  console.error(`\ncheck:contrast: ${failed} problémů`);
  process.exit(1);
}
console.log(`check:contrast: OK (${pairs.length} dvojic)`);
