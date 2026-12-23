/**
 * Vytiskne /cv/ a /en/cv/ ze sestaveného webu (dist/) do PDF v dist/cv/.
 * Spouští se po `npm run build` v CI i při nasazení; PDF se do gitu neukládají.
 *
 *   npm run build && npm run build:cv
 *
 * Když se CV nevejde na jednu stranu, skončí chybou – nenasadí se rozsypané.
 */
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve } from './serve-cv-gaze.mjs';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const PAGES = [
  { path: 'cv/', file: 'martin-luskac-cv.pdf' },
  { path: 'en/cv/', file: 'martin-luskac-cv-en.pdf' },
];
if (!existsSync(join(dist, 'cv', 'index.html'))) {
  console.error('build:cv – chybí dist/cv/index.html, nejdřív spusťte npm run build');
  process.exit(1);
}

const server = await serve(dist);
// v CI Chromium z Playwrightu, místně nainstalovaný Chrome (jako playwright.config.ts)
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' });
let failed = false;
try {
  // šířka a výška tiskové plochy A4 (okraje 15 a 18 mm v _Cv.astro) – kolik místa ještě zbývá
  const area = { width: Math.floor((174 / 25.4) * 96), height: Math.floor((267 / 25.4) * 96) };
  const page = await browser.newPage({ viewport: area });
  for (const { path, file } of PAGES) {
    const res = await page.goto(server.url + path, { waitUntil: 'load' });
    if (!res?.ok()) throw new Error(`${path}: HTTP ${res?.status()}`);
    await page.emulateMedia({ media: 'print' });
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').length;
    });
    if (!fonts) throw new Error(`${path}: písmo se nenačetlo`);
    const used = await page.evaluate(() => document.querySelector('main')?.getBoundingClientRect().height ?? 0);
    const out = join(dist, 'cv', file);
    const pdf = await page.pdf({ path: out, format: 'A4', preferCSSPageSize: true, printBackground: true, tagged: true });
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    console.log(`${file}: ${pages} str., ${Math.round(statSync(out).size / 1024)} kB, výška ${Math.round((used / area.height) * 100)} % strany`);
    if (pages !== 1) {
      console.error(`build:cv – ${file} má ${pages} str. místo jedné; zkraťte text na ${path}`);
      failed = true;
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failed) process.exit(1);
