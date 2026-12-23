/**
 * check:ui – statická kontrola stylů proti chybám, které se dřív dostaly až na telefon.
 *
 *   npm run check:ui        (spouští se i v `npm run check`, tedy v CI u každého PR)
 *
 * Prochází src/**\/*.css a <style> bloky v src/**\/*.astro, CSS parsuje přes PostCSS
 * a hlásí:
 *   hover      pravidlo s :hover mimo @media (hover: hover)
 *              → na dotyku Chrome nechá :hover „viset“ po klepnutí (PR #11)
 *   focus      zvýraznění přes :focus místo :focus-visible
 *              → po klepnutí/kliknutí zůstane prvek zvýrazněný (povolené: :focus-within,
 *                :focus-visible a reset `outline: none|0` bez dalších vlastností)
 *   safe-area  env(safe-area-inset-*) – web nemá viewport-fit=cover, Chrome na Androidu
 *              ale v prvním snímku stránky krátce vrací nenulový inset → lišta poskočí (PR #10)
 *
 * Výjimka: komentář uvnitř pravidla (nebo těsně před ním)
 *   /* check:ui allow <hover|focus|safe-area>: důvod *\/
 * Důvod je povinný.
 *
 * Prvky skryté do spuštění skriptu (hidden / display:none, PR #9) se staticky spolehlivě
 * poznat nedají – hlídají je testy „rozvržení nečeká na skripty“ a „posun rozvržení“
 * v tests/ui.spec.ts.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');

const HELP = {
  hover:
    'Zabalte pravidlo do `@media (hover: hover) { … }` – na dotykovém zařízení jinak zvýraznění zůstane viset po klepnutí.',
  focus:
    'Použijte `:focus-visible` (zvýraznění jen při ovládání klávesnicí); `:focus` zůstane viset po klepnutí/kliknutí.',
  'safe-area':
    'Nepoužívejte env(safe-area-inset-*): bez viewport-fit=cover má být 0, ale Chrome na Androidu ho v prvním snímku krátce vrací nenulový a prvek poskočí. Pokud je opravdu potřeba, přidejte výjimku s důvodem.',
};

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(css|astro)$/.test(name)) out.push(p);
  }
  return out;
}

/** Vrátí CSS bloky souboru: [{ css, lineOffset }] */
function styleBlocks(file, text) {
  if (file.endsWith('.css')) return [{ css: text, lineOffset: 0 }];
  const blocks = [];
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) {
    const start = m.index + m[0].indexOf('>') + 1;
    blocks.push({ css: m[1], lineOffset: text.slice(0, start).split('\n').length - 1 });
  }
  return blocks;
}

/** Komentáře s výjimkou uvnitř pravidla nebo těsně před ním. */
function allowed(node, kind) {
  const re = new RegExp(`check:ui\\s+allow\\s+${kind}\\s*:\\s*\\S`);
  const comments = [];
  if (node.nodes) node.nodes.forEach((n) => n.type === 'comment' && comments.push(n.text));
  const prev = node.prev();
  if (prev && prev.type === 'comment') comments.push(prev.text);
  return comments.some((c) => re.test(c));
}

function insideHoverMedia(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'media' && /\(\s*hover\s*:\s*hover\s*\)/.test(p.params)) return true;
  }
  return false;
}

const problems = [];
let filesChecked = 0;

for (const file of walk(SRC)) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  const blocks = styleBlocks(file, text);
  filesChecked++;

  // safe-area mimo <style> (např. inline style atribut v šabloně) – textová pojistka
  if (file.endsWith('.astro')) {
    const outside = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, (s) => s.replace(/[^\n]/g, ' '));
    outside.split('\n').forEach((line, i) => {
      if (/safe-area-inset/.test(line) && !/check:ui allow safe-area\s*:\s*\S/.test(line)) {
        problems.push({ file: rel, line: i + 1, kind: 'safe-area', what: line.trim() });
      }
    });
  }

  for (const { css, lineOffset } of blocks) {
    let root;
    try {
      root = postcss.parse(css, { from: file });
    } catch (e) {
      problems.push({ file: rel, line: (e.line ?? 1) + lineOffset, kind: 'parse', what: e.reason ?? String(e) });
      continue;
    }
    const at = (node) => (node.source?.start?.line ?? 1) + lineOffset;

    root.walkRules((rule) => {
      const sel = rule.selector;
      if (/:hover\b/.test(sel) && !insideHoverMedia(rule) && !allowed(rule, 'hover')) {
        problems.push({ file: rel, line: at(rule), kind: 'hover', what: sel });
      }
      if (/:focus(?![-\w])/.test(sel) && !allowed(rule, 'focus')) {
        const decls = rule.nodes.filter((n) => n.type === 'decl');
        const isOutlineReset =
          decls.length > 0 && decls.every((d) => /^outline(-style)?$/.test(d.prop) && /^(none|0)$/.test(d.value.trim()));
        if (!isOutlineReset) problems.push({ file: rel, line: at(rule), kind: 'focus', what: sel });
      }
    });

    root.walkDecls((decl) => {
      if (/env\(\s*safe-area-inset-/.test(decl.value)) {
        const rule = decl.parent;
        if (!allowed(rule, 'safe-area')) {
          problems.push({ file: rel, line: at(decl), kind: 'safe-area', what: `${decl.prop}: ${decl.value}` });
        }
      }
    });
  }
}

if (problems.length) {
  console.error(`check:ui – nalezeno problémů: ${problems.length}\n`);
  for (const p of problems) {
    console.error(`${p.file}:${p.line}  [${p.kind}]  ${p.what}`);
    if (HELP[p.kind]) console.error(`    → ${HELP[p.kind]}`);
  }
  console.error(`\nVýjimka (jen s důvodem): /* check:ui allow <hover|focus|safe-area>: důvod */ uvnitř pravidla.`);
  process.exit(1);
}
console.log(`check:ui – OK (${filesChecked} souborů: :hover jen v @media (hover: hover), fokus přes :focus-visible, bez env(safe-area-inset-*))`);
