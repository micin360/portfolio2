/**
 * CV: stránky /cv/ a /en/cv/ a PDF, která z nich vyrobí scripts/build-cv.mjs
 * (v CI po buildu). Hlídá jednu stranu, čitelný text ve správném pořadí a to, že se
 * ven nedostane telefon ani jiný e-mail.
 */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const EMAIL = 'm.luskac.95@gmail.com';
const PROJECTS = ['cosmetic-bottles', 'metahuman-marvelous-substance', 'cat', 'custom-cloth-solver', 'button-device', 'metahuman-niagara-set-dressing'];
const VARIANTS = [
  {
    path: 'cv/',
    prefix: '',
    file: 'martin-luskac-cv.pdf',
    order: ['Martin Luskač', '3D, motion a grafika pro značky a hry', EMAIL, 'Jižní Morava / Brno', 'Profil', 'Vybrané práce', 'Kosmetické lahvičky', 'Muž s kuší', 'rigging kuše', 'Kočka z paprsků', 'model podle referencí', 'Bota z bublin', 'OP-1 – produktový render', 'Muž s pochodní', 'Dovednosti', 'Řízení AI agentů: návrh vlastních nástrojů, zadání, zkoušení', 'Zkušenosti', 'Volná noha', 'Výpravčí', 'Správa železnic', 'DATART', 'Vzdělání', 'Osmileté gymnázium s maturitou, 2007–2016', 'Angličtina B2', 'Spolupráce'],
  },
  {
    path: 'en/cv/',
    prefix: 'en/',
    file: 'martin-luskac-cv-en.pdf',
    order: ['Martin Luskač', '3D, motion and graphics for brands and games', EMAIL, 'Jižní Morava / Brno', 'Profile', 'Selected work', 'Cosmetic bottles', 'Man with a crossbow', 'crossbow rigging', 'Cat made of rays', 'model made from references', 'Bubble shoe', 'OP-1 – product render', 'Man with a torch', 'Skills', 'AI agent direction: designing my own tools, briefing, testing', 'Experience', 'Freelance', 'Train dispatcher', 'Správa železnic', 'DATART', 'Education', 'Eight-year grammar school', 'English B2', 'Working together'],
  },
];

/** Žádný telefon (devět číslic, i s mezerami a předvolbou) a jen jeden povolený e-mail. */
function expectPrivate(text: string) {
  expect(text.match(/(?:\+|00)\s?\d{2,3}[\s.-]?\d{3}|\b\d{3}[\s.-]?\d{3}[\s.-]?\d{3}\b/g), 'vypadá to jako telefon').toBeNull();
  expect([...new Set(text.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g))]).toEqual([EMAIL]);
}

function expectOrder(text: string, order: string[]) {
  let from = 0;
  for (const part of order) {
    const at = text.indexOf(part, from);
    expect(at, `„${part}“ chybí nebo je ve špatném pořadí`).toBeGreaterThanOrEqual(0);
    from = at + part.length;
  }
}

for (const v of VARIANTS) {
  test(`${v.file}: jedna strana A4, vybíratelný text, vložené písmo, žádné soukromé údaje`, async ({ page }, info) => {
    test.skip(info.project.name === 'android', 'stačí jednou (desktop)');
    const raw = readFileSync(fileURLToPath(new URL(`../dist/cv/${v.file}`, import.meta.url)));
    const pdf = await getDocument({ data: new Uint8Array(raw), verbosity: 0 }).promise;
    expect(pdf.numPages, 'počet stran').toBe(1);
    const sheet = await pdf.getPage(1);
    const [, , width, height] = sheet.view;
    expect(Math.abs(width - 595.3), 'šířka A4').toBeLessThan(2);
    expect(Math.abs(height - 841.9), 'výška A4').toBeLessThan(2);

    const { items } = await sheet.getTextContent();
    const text = items
      .map((i) => ('str' in i ? i.str + (i.hasEOL ? ' ' : '') : ''))
      .join('')
      .replace(/\s+/g, ' ');
    expectOrder(text, v.order);
    expectPrivate(text);

    // odkazy vedou na veřejný web
    const links = (await sheet.getAnnotations()).map((a) => a.url as string | undefined).filter(Boolean);
    for (const slug of PROJECTS) {
      expect(links).toContain(`https://micin360.github.io/portfolio2/${v.prefix}projects/${slug}/`);
    }
    expect(links).toContain(`mailto:${EMAIL}`);

    // písmo je v souboru jako TrueType, ne kresby (Type 3) ani odkaz na písmo v počítači
    const source = raw.toString('latin1');
    expect(source).toMatch(/\/FontFile2/);
    expect(source).not.toMatch(/\/Subtype\s*\/Type3/);
    expectPrivate(JSON.stringify((await pdf.getMetadata()).info).replace(/D:\d+[^"]*/g, '') + EMAIL);

    // dá se stáhnout z webu
    const res = await page.request.get(`cv/${v.file}`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/pdf');
  });

  test(`/${v.path}: noindex, bez vodorovného posuvníku, odkazy fungují`, async ({ page }) => {
    await page.goto(v.path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('h1')).toHaveText('Martin Luskač');
    const text = await page.locator('main').innerText();
    expectOrder(text, v.order);
    expectPrivate(text);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator('.tools a[download]')).toHaveAttribute('href', `/portfolio2/cv/${v.file}`);
    const hrefs = await page.locator('a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    for (const href of hrefs) {
      const local = href.replace('https://micin360.github.io', new URL(page.url()).origin);
      if (!local.startsWith(new URL(page.url()).origin)) continue;
      expect((await page.request.get(local)).status(), href).toBe(200);
    }
  });
}
