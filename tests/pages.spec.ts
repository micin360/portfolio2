/**
 * Vzhled vnitřních stránek (seznam prací, Lab, detail, EZDraft, 404) na 360, 390, 768, 1440 a 1920 px:
 *   - nic nepřeteče do stran, obří nadpisy jsou celé a kreslí se správným písmem, bez posunu
 *     rozvržení, konzole čistá
 *   - detail má barvu práce z úvodu, obrázek jde až do kraje a postup je hned za ním;
 *     místa pro chybějící mezikroky se neukazují
 *   - výřezy karet ukazují to podstatné, texty mají kontrast
 *   - klávesnice, omezený pohyb
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { contrast } from '../scripts/contrast.mjs';
import { emWidth } from '../src/lib/wide-font';
import { WORK_COLORS } from '../src/lib/work-colors';

const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const isPhone = (project: string) => project === 'android';
const mine = (width: number, project: string) => width <= 768 === isPhone(project);

const DIR = 'src/content/projects/cs';
const source = (slug: string) => readFileSync(`${DIR}/${slug}.md`, 'utf8');
const SLUGS = readdirSync(DIR)
  .map((f) => f.replace(/\.md$/, ''))
  .filter((s) => !/^draft: true$/m.test(source(s)));
const hasImage = (slug: string) => /^thumbnail: \S/m.test(source(slug));
const LISTS = ['projects/', 'lab/', 'ezdraft/', '404.html'];
const PAGES = [...LISTS, 'en/projects/', 'en/lab/', 'en/ezdraft/', ...SLUGS.flatMap((s) => [`projects/${s}/`, `en/projects/${s}/`])];
const rgb = (h: string) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
const color = (slug: string) => WORK_COLORS[slug] ?? WORK_COLORS.plain;

/** Podstatná část obrázku (podíly): zleva, shora, zprava, zdola. Stejná měření jako v tests/home.spec.ts. */
const SUBJECT: Record<string, [number, number, number, number]> = {
  'cosmetic-bottles-2': [0.43, 0.1, 0.57, 0.83],
  'custom-cloth-solver-1': [0.13, 0.08, 0.86, 0.86],
  'metahuman-marvelous-substance-1': [0.35, 0.16, 0.83, 0.98],
  'button-device-1': [0.16, 0.17, 0.98, 0.82],
  'cat-3': [0.1, 0.13, 0.88, 0.73],
  'metahuman-niagara-set-dressing-2': [0.36, 0.06, 0.8, 0.98],
  'metahuman-likeness-1': [0.32, 0.1, 0.67, 0.95],
};

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }),
  );
});

for (const size of SIZES) {
  test.describe(`vnitřní stránky ${size.width} px`, () => {
    test.beforeEach(async ({ page }, info) => {
      test.skip(!mine(size.width, info.project.name), 'jiné zařízení');
      await page.setViewportSize(size);
    });

    // dvě poloviny, aby běžely souběžně
    for (const half of [0, 1]) {
      test(`nic nepřeteče, nadpisy celé, posun rozvržení 0, konzole čistá (${half + 1}/2)`, async ({ page }) => {
        test.setTimeout(150_000);
        const problems: string[] = [];
        let path = '';
        page.on('console', (m) => m.type() === 'error' && problems.push(`${path}: ${m.text()}`));
        page.on('pageerror', (e) => problems.push(`${path}: ${e.message}`));
        await page.addInitScript(() => {
          (window as any).__cls = [];
          new PerformanceObserver((l) => {
            for (const e of l.getEntries() as any[])
              (window as any).__cls.push([e.value, ...e.sources.map((s: any) => s.node?.className || s.node?.nodeName)].join(' '));
          }).observe({ type: 'layout-shift', buffered: true });
        });
        for (path of PAGES.filter((_, i) => i % 2 === half)) {
          await page.goto(path);
          await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
          const got = await page.evaluate(() => {
            const W = document.documentElement.clientWidth;
            const big = [...document.querySelectorAll<HTMLElement>('.big')].filter((e) => e.getClientRects().length);
            const rangeOf = (el: Element) => {
              const r = document.createRange();
              r.selectNodeContents(el);
              return r.getBoundingClientRect();
            };
            return {
              overflow: document.documentElement.scrollWidth - W,
              wide: [...document.querySelectorAll<HTMLElement>('body *')]
                .filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > W + 0.5)
                .slice(0, 6)
                .map((e) => `${e.nodeName}.${e.className} ${e.getBoundingClientRect().right.toFixed(1)}`),
              count: big.length,
              cut: big.flatMap((el) => {
                const b = rangeOf(el);
                const box = (el.closest('.big-box, .project-card') ?? document.querySelector('main')!).getBoundingClientRect();
                return b.left < box.left - 0.5 || b.right > box.right + 0.5 ? [`${el.innerText}: ${b.left} až ${b.right}`] : [];
              }),
              lines: big.flatMap((el) =>
                [...el.querySelectorAll<HTMLElement>('.ln')].map((ln) => ({
                  text: ln.innerText.trim(),
                  em: rangeOf(ln).width / parseFloat(getComputedStyle(ln).fontSize),
                })),
              ),
              cls: (window as any).__cls as string[],
            };
          });
          if (got.overflow > 0) problems.push(`${path}: přetéká o ${got.overflow} px (${got.wide.join('; ')})`);
          if (!got.count) problems.push(`${path}: chybí obří nadpis`);
          problems.push(...got.cut.map((c) => `${path}: uříznuté ${c}`), ...got.cls.map((c) => `${path}: posun ${c}`));
          for (const l of got.lines) {
            // šipku kreslí systémové písmo
            const k = l.em / emWidth(l.text);
            if (k > 1.001 || (k < 0.95 && !l.text.includes('→'))) problems.push(`${path}: „${l.text}“ má šířku ${k.toFixed(3)} tabulky`);
          }
        }
        expect(problems, problems.join('\n')).toEqual([]);
      });
    }

    test('detail: barva práce, obrázek až do kraje, postup hned za ním, další práce přes celou šířku', async ({ page }) => {
      test.setTimeout(120_000);
      for (const slug of SLUGS) {
        await page.goto(`projects/${slug}/`);
        const g = await page.evaluate(() => {
          const box = (s: string) => {
            const el = [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.getClientRects().length);
            if (!el) return null;
            const b = el.getBoundingClientRect();
            return { left: b.left, right: b.right, top: b.top + scrollY, bottom: b.bottom + scrollY, width: b.width, height: b.height };
          };
          const img = document.querySelector<HTMLImageElement>('.cover img');
          const look = (s: string) => {
            const c = getComputedStyle(document.querySelector(s)!);
            return [c.backgroundColor, c.color];
          };
          return {
            W: document.documentElement.clientWidth,
            article: look('.detail'),
            next: look('.next-card'),
            nextHref: document.querySelector('.next-card')!.getAttribute('href')!,
            nextBox: box('.next-card')!,
            cover: box('.cover img'),
            file: img && { name: img.src.split('/').pop()!, w: img.naturalWidth || Number(img.getAttribute('width')), h: Number(img.getAttribute('height')) },
            about: box('.about')!,
            process: box('.about h2')!,
            top: box('.top')!,
            after: box('.media section, .next-card')!,
            mediaTitle: box('.media-title'),
            pairs: [...document.querySelectorAll<HTMLElement>('.shot--pair')]
              .filter((e) => e.getClientRects().length)
              .map((e) => e.getBoundingClientRect())
              .map((b) => ({ left: b.left, right: b.right, top: b.top })),
          };
        });
        const c = color(slug);
        expect(g.article, slug).toEqual([rgb(c.bg), rgb(c.ink)]);
        const n = color(g.nextHref.split('/').filter(Boolean).pop()!);
        expect(g.next, `${slug}: další práce`).toEqual([rgb(n.bg), rgb(n.ink)]);
        expect(Math.abs(g.nextBox.width - g.W), `${slug}: další práce`).toBeLessThanOrEqual(1);
        // za postupem hned další obrázky, videa nebo další práce: žádná díra
        expect(Math.abs(g.after.top - g.top.bottom), `${slug}: díra za postupem`).toBeLessThanOrEqual(1);
        if (g.mediaTitle && g.cover) expect(g.mediaTitle.top - g.cover.bottom, `${slug}: nadpis nalepený na obrázku`).toBeGreaterThanOrEqual(24);
        // dvojice obrázků vždy celá a přes celou šířku
        expect(g.pairs.length % 2, `${slug}: půlka dvojice`).toBe(0);
        if (size.width >= 768)
          for (let i = 0; i < g.pairs.length; i += 2) {
            const [a, b] = [g.pairs[i], g.pairs[i + 1]];
            expect(Math.abs(a.top - b.top), `${slug}: dvojice není vedle sebe`).toBeLessThanOrEqual(1);
            expect(Math.abs(a.left) + Math.abs(b.right - g.W), `${slug}: dvojice není přes celou šířku`).toBeLessThanOrEqual(1);
          }
        expect(g.cover !== null, slug).toBe(hasImage(slug));
        if (!g.cover || !g.file) continue;
        const ratio = g.cover.width / g.cover.height;
        const natural = g.file.w / g.file.h;
        if (slug === 'metahuman-likeness') {
          // černé pruhy v souboru (do 0,215 a od 0,785 šířky) jsou mimo
          expect(ratio / natural).toBeLessThanOrEqual(0.57);
          expect(ratio / natural).toBeGreaterThan(0.5);
        } else if (slug !== 'lilith-sculpting') expect(ratio, `${slug}: obrázek není celý`).toBeCloseTo(natural, 1);
        if (size.width >= 768 && ratio < 1.4) {
          // obrázek vpravo až do kraje, postup vedle něj
          expect(Math.abs(g.cover.right - g.W), slug).toBeLessThanOrEqual(1);
          expect(g.about.right, slug).toBeLessThanOrEqual(g.cover.left + 1);
          expect(g.process.top, `${slug}: postup není vedle obrázku`).toBeLessThan(g.cover.bottom);
        } else {
          expect(Math.abs(g.cover.width - Math.min(g.W, g.file.w * 2.3)), slug).toBeLessThanOrEqual(1.5);
          expect(g.about.top - g.cover.bottom, slug).toBeLessThanOrEqual(1);
          expect(g.about.top, slug).toBeGreaterThanOrEqual(g.cover.bottom - 1);
        }
      }
    });

    test('seznam prací: barvy, plochy od kraje ke kraji, z obrázku je vidět to podstatné', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('projects/');
      const cards = await page.locator('[data-project-list] .project-card').evaluateAll((els) =>
        els.map((el) => {
          const img = el.querySelector('img')!;
          const frame = el.querySelector('.work-frame')!.getBoundingClientRect();
          const box = img.getBoundingClientRect();
          const [w, h] = [Number(img.getAttribute('width')), Number(img.getAttribute('height'))];
          const k = Math.max(box.width / w, box.height / h);
          const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
          const left = box.left + (box.width - w * k) * px;
          const top = box.top + (box.height - h * k) * py;
          const seen = {
            left: Math.max(frame.left, box.left),
            right: Math.min(frame.right, box.right),
            top: Math.max(frame.top, box.top),
            bottom: Math.min(frame.bottom, box.bottom),
          };
          const c = getComputedStyle(el);
          return {
            slug: el.querySelector('.title a')!.getAttribute('href')!.split('/').filter(Boolean).pop()!,
            file: img.getAttribute('src')!.split('/').pop()!.replace('.webp', ''),
            look: [c.backgroundColor, c.color],
            window: [(seen.left - left) / (w * k), (seen.top - top) / (h * k), (seen.right - left) / (w * k), (seen.bottom - top) / (h * k)],
            box: [el.getBoundingClientRect().left, el.getBoundingClientRect().right],
            W: document.documentElement.clientWidth,
            links: el.querySelectorAll('a').length,
          };
        }),
      );
      expect(cards).toHaveLength(12);
      cards.forEach((c, i) => {
        expect(c.look, c.slug).toEqual([rgb(color(c.slug).bg), rgb(color(c.slug).ink)]);
        expect(c.links, `${c.slug}: jeden odkaz na jazyk`).toBe(2);
        const [from, to] = size.width >= 768 ? (i % 2 ? [c.W / 2, c.W] : [0, c.W / 2]) : [0, c.W];
        expect(Math.abs(c.box[0] - from) + Math.abs(c.box[1] - to), c.slug).toBeLessThanOrEqual(1);
        const s = SUBJECT[c.file];
        if (s) {
          expect(c.window[0], `${c.slug}: uříznuté vlevo`).toBeLessThanOrEqual(s[0] + 0.005);
          expect(c.window[1], `${c.slug}: uříznuté nahoře`).toBeLessThanOrEqual(s[1] + 0.005);
          expect(c.window[2], `${c.slug}: uříznuté vpravo`).toBeGreaterThanOrEqual(s[2] - 0.005);
          expect(c.window[3], `${c.slug}: uříznuté dole`).toBeGreaterThanOrEqual(s[3] - 0.005);
        }
        if (c.slug === 'metahuman-likeness') {
          expect(c.window[0], 'černý pruh vlevo').toBeGreaterThanOrEqual(0.215);
          expect(c.window[2], 'černý pruh vpravo').toBeLessThanOrEqual(0.785);
        }
      });
    });
  });
}

test('každá práce s obrázkem má vlastní barvu', () => {
  expect(SLUGS.filter((s) => hasImage(s) && !WORK_COLORS[s])).toEqual([]);
});

/** Texty, které nemají proti své ploše dost kontrastu (velké písmo 3 : 1, ostatní 4,5 : 1). */
async function lowContrast(page: Page) {
  const texts = await page.evaluate(() => {
    const hex = (c: string) => {
      const m = c.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);
      if (!m) return `? ${c}`;
      return m[4] === '0' ? '' : '#' + m.slice(1, 4).map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('');
    };
    return [...document.querySelectorAll<HTMLElement>('main *')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && e.getClientRects().length && !e.closest('.visually-hidden, script, style'))
      .map((e) => {
        let bg = '';
        for (let n: HTMLElement | null = e; n && !bg; n = n.parentElement) bg = hex(getComputedStyle(n).backgroundColor);
        const c = getComputedStyle(e);
        return { text: e.innerText.trim().slice(0, 30), fg: hex(c.color), bg, large: parseFloat(c.fontSize) >= 24 };
      });
  });
  expect(texts.length).toBeGreaterThan(5);
  return texts.flatMap((t) => {
    if (!/^#/.test(t.fg) || !/^#/.test(t.bg)) return [`${t.text}: barvy ${t.fg} / ${t.bg}`];
    const r = contrast(t.fg, t.bg);
    return r < (t.large ? 3 : 4.5) ? [`${t.text}: ${t.fg} na ${t.bg} = ${r.toFixed(2)}`] : [];
  });
}

test('kontrast textů na barevných plochách', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'stačí jednou (desktop)');
  test.setTimeout(120_000);
  const bad: string[] = [];
  for (const path of [...LISTS, ...SLUGS.map((s) => `projects/${s}/`)]) {
    await page.goto(path);
    bad.push(...(await lowContrast(page)).map((b) => `${path}: ${b}`));
  }
  expect(bad, bad.join('\n')).toEqual([]);
});

test('klávesnice: na kartu i další práci jeden krok, vždy vidět a s obrysem', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'jen počítač');
  test.setTimeout(120_000);
  const walk = async (path: string) => {
    await page.goto(path);
    await page.waitForLoadState('load');
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(40);
      const at = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        if (!el || el === document.body) return null;
        const ring = (e: Element, pseudo?: string) => getComputedStyle(e, pseudo).outlineStyle !== 'none';
        return {
          name: el.getAttribute('aria-label') ?? el.innerText.trim().replace(/\s+/g, ' '),
          ring: ring(el) || ring(el, '::before') || [...el.querySelectorAll('.play')].some((e) => ring(e)),
        };
      });
      if (!at) break;
      expect(at.ring, `${path}: ${at.name}`).toBe(true);
      await expect(page.locator(':focus'), `${path}: ${at.name}`).toBeInViewport({ timeout: 3000 });
      seen.push(at.name);
      if (at.name === 'Zdrojový kód') break;
    }
    return seen;
  };
  const list = await walk('projects/');
  for (const t of ['Kosmetické lahvičky', 'Bota z bublin', 'Muž s kuší', 'Digitální dvojník']) expect(list.filter((n) => n === t), t).toHaveLength(1);
  const detail = await walk('projects/pcg-foliage/');
  const order = ['Zpět na práce', 'Technický postup', 'Přehrát video', 'Další projekt Digitální dvojník', 'Všechny práce'].map((n) => detail.indexOf(n));
  expect(order, detail.join(' | ')).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

// zapíná se missingSteps v src/site.config.ts
test('chybějící mezikroky nejsou na žádném detailu, ani skrytě v HTML', async ({ request }) => {
  for (const path of SLUGS.flatMap((s) => [`projects/${s}/`, `en/projects/${s}/`])) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html.match(/sem přijd(e|ou)|goes? here|data-missing-step/i)?.[0], path).toBeUndefined();
  }
});

test('omezený pohyb: nic skryté ani posunuté', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['projects/', 'lab/', 'projects/metahuman-marvelous-substance/']) {
    await page.goto(path);
    await page.waitForLoadState('load');
    const hidden = await page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>('main [data-reveal], main img')].filter(
          (el) => el.getClientRects().length && (getComputedStyle(el).opacity !== '1' || getComputedStyle(el).transform !== 'none'),
        ).length,
    );
    expect(hidden, path).toBe(0);
  }
});

test('po projetí stránky nezůstane nic skryté', async ({ page }) => {
  for (const path of ['projects/', 'lab/', 'projects/pcg-foliage/', 'projects/cat/']) {
    await page.goto(path);
    await page.waitForLoadState('load');
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.6) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 80));
      }
    });
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main [data-reveal], main img[data-img]')]
            .filter((e) => e.getClientRects().length && getComputedStyle(e).opacity !== '1')
            .map((e) => `${e.className} ${e.innerText?.slice(0, 20)}`),
        ),
      )
      .toEqual([]);
  }
});
