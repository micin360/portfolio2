/**
 * Vzhled úvodní stránky na 360, 390, 768, 1440 a 1920 px:
 *   - nic nepřeteče do stran, obří nadpisy jsou celé a kreslí se správným písmem, CLS 0, konzole čistá
 *   - práce: barva od kraje ke kraji, hlavní práce na celou obrazovku, z obrázku zůstane vidět to
 *     podstatné a text ho nezakrývá, písmo má kontrast (měří se vykreslené body)
 *   - křivka nekříží text a je vidět v mezerách mezi pracemi
 *   - klávesnice, klepnutí, omezený pohyb, „Pustit video“
 */
import { expect, test, type Page } from '@playwright/test';
import { contrast } from '../scripts/contrast.mjs';
import { emWidth } from '../src/lib/wide-font';
import { HOME_WORKS } from '../src/lib/home';
import { WORK_COLORS } from '../src/lib/work-colors';

const OFF = '?3d=off';
const PHONES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
];
const TABLET = { width: 768, height: 1024 };
const DESKTOPS = [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const SIZES = [...PHONES, TABLET, ...DESKTOPS];
const isPhone = (project: string) => project === 'android';
/** Úzké šířky na telefonu, široké na počítači. */
const mine = (width: number, project: string) => width <= 768 === isPhone(project);

/** Podstatná část obrázku (podíly šířky a výšky): zleva, shora, zprava, zdola. Změřeno ze souborů. */
const SUBJECT: Record<string, [number, number, number, number]> = {
  'cosmetic-bottles-1': [0.37, 0.33, 0.62, 0.79],
  'cosmetic-bottles-2': [0.43, 0.1, 0.57, 0.83],
  'metahuman-marvelous-substance-1': [0.35, 0.16, 0.83, 0.98],
  'button-device-1': [0.16, 0.17, 0.98, 0.82],
  'cat-3': [0.1, 0.13, 0.88, 0.73],
  'metahuman-niagara-set-dressing-2': [0.36, 0.06, 0.8, 0.98],
  'metahuman-likeness-1': [0.32, 0.1, 0.67, 0.95],
};

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

/** Projede stránku až dolů (líné obrázky, nabíhání, křivka) a zůstane tam. */
async function scrollDown(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.6) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 100));
    }
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  });
  await page.waitForTimeout(1200);
}

test.beforeEach(async ({ page }) => {
  // YouTube se nenačítá
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }),
  );
});

for (const size of SIZES) {
  test.describe(`${size.width} px`, () => {
    test.beforeEach(async ({ page }, info) => {
      test.skip(!mine(size.width, info.project.name), 'jiné zařízení');
      await page.setViewportSize(size);
    });

    for (const lang of ['', 'en/']) {
      test(`/${lang}: nic nepřeteče, nadpisy celé, posun rozvržení 0, konzole čistá`, async ({ page }) => {
        const errors = collectErrors(page);
        await page.addInitScript(() => {
          (window as any).__cls = [];
          new PerformanceObserver((l) => {
            for (const e of l.getEntries() as any[])
              (window as any).__cls.push([e.value, ...e.sources.map((s: any) => s.node?.className || s.node?.nodeName)].join(' '));
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await page.goto(lang + OFF);
        await page.evaluate(() => document.fonts.ready);
        await scrollDown(page);
        const got = await page.evaluate(() => {
          const W = document.documentElement.clientWidth;
          const big = [...document.querySelectorAll<HTMLElement>('.big')].filter((e) => e.getClientRects().length);
          return {
            overflow: document.documentElement.scrollWidth - W,
            count: big.length,
            cut: big.flatMap((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const b = range.getBoundingClientRect();
              const box = (el.closest('.work') ?? document.querySelector('main')!).getBoundingClientRect();
              return b.left < box.left || b.right > box.right ? [`${el.innerText}: ${b.left} až ${b.right}`] : [];
            }),
            lines: big.flatMap((el) =>
              [...el.querySelectorAll<HTMLElement>('.ln')].map((ln) => {
                // šířka samotného textu (na telefonu je .ln blok přes celou šířku nadpisu)
                const range = document.createRange();
                range.selectNodeContents(ln);
                return {
                  text: ln.innerText.trim(),
                  em: range.getBoundingClientRect().width / parseFloat(getComputedStyle(ln).fontSize),
                  stretch: getComputedStyle(ln).fontStretch,
                };
              }),
            ),
            cls: (window as any).__cls,
          };
        });
        expect(got.overflow).toBeLessThanOrEqual(0);
        expect(got.count).toBeGreaterThan(16);
        expect(got.cut).toEqual([]);
        // šířka vykreslených řádků odpovídá tabulce písma: žádný znak (háčky, čárky) z náhradního řezu
        for (const l of got.lines) {
          expect(l.stretch).toBe('151%');
          expect(l.em / emWidth(l.text), `${l.text}: jiné písmo`).toBeGreaterThan(0.95);
          expect(l.em / emWidth(l.text), `${l.text}: širší než tabulka`).toBeLessThanOrEqual(1.001);
        }
        expect(got.cls).toEqual([]);
        expect(errors).toEqual([]);
      });
    }

    test('práce: barva od kraje ke kraji, hlavní na celou obrazovku, podstatné z obrázku je vidět', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(OFF);
      await page.evaluate(() => document.fonts.ready);
      for (const w of HOME_WORKS) {
        const g = await page.locator(`[data-work="${w.slug}"]`).evaluate(async (el) => {
          const img = el.querySelector('img')!;
          img.scrollIntoView({ block: 'center', behavior: 'instant' });
          await img.decode();
          const rect = (b: DOMRect) => ({ left: b.left + scrollX, top: b.top + scrollY, right: b.right + scrollX, bottom: b.bottom + scrollY });
          const box = img.getBoundingClientRect();
          // výřez object-fit: cover
          const k = Math.max(box.width / img.naturalWidth, box.height / img.naturalHeight);
          const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
          const [iw, ih] = [img.naturalWidth * k, img.naturalHeight * k];
          const cs = getComputedStyle(el);
          const texts = [...el.querySelectorAll<HTMLElement>('h3 .ln, .say, .small, .tag, .how-btn')]
            .filter((t) => t.getClientRects().length)
            .map((t) => {
              const range = document.createRange();
              range.selectNodeContents(t);
              return { name: t.innerText.trim(), ...rect((t.matches('.tag, .how-btn, .ln') ? t : range).getBoundingClientRect()) };
            });
          return {
            file: img.currentSrc.split('/').pop()!.replace('.webp', ''),
            panel: rect(el.getBoundingClientRect()),
            frame: rect(el.querySelector('.work-pic')!.getBoundingClientRect()),
            image: { left: box.left + scrollX + (box.width - iw) * px, top: box.top + scrollY + (box.height - ih) * py, w: iw, h: ih },
            texts,
            bg: cs.backgroundColor,
            color: cs.color,
            radius: getComputedStyle(el.querySelector('.work-pic')!).borderRadius + getComputedStyle(img).borderRadius,
            W: document.documentElement.clientWidth,
          };
        });
        const name = `${w.slug} (${g.file})`;
        const rgb = (h: string) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
        expect(g.bg, name).toBe(rgb(WORK_COLORS[w.slug].bg));
        expect(g.color, name).toBe(rgb(WORK_COLORS[w.slug].ink));
        expect(g.radius, name).toBe('0px0px');
        // šířka plochy i obrázku
        const half = w.layout === 'half' && size.width >= 768;
        const width = half ? g.W / 2 : g.W;
        expect(Math.abs(g.panel.right - g.panel.left - width), name).toBeLessThanOrEqual(1);
        expect(Math.abs(g.frame.right - g.frame.left - width), name).toBeLessThanOrEqual(1);
        if (w.layout === 'full') {
          const h = (g.panel.bottom - g.panel.top) / size.height;
          expect(h, `${name}: výška`).toBeGreaterThanOrEqual(0.99);
          expect(h, `${name}: výška`).toBeLessThanOrEqual(1.35);
        }
        // podstatná část uvnitř rámečku a bez textu
        const s = SUBJECT[g.file];
        if (s) {
          const sub = {
            left: g.image.left + g.image.w * s[0],
            top: g.image.top + g.image.h * s[1],
            right: g.image.left + g.image.w * s[2],
            bottom: g.image.top + g.image.h * s[3],
          };
          expect(sub.left, `${name}: uříznuté vlevo`).toBeGreaterThanOrEqual(g.frame.left - 1);
          expect(sub.right, `${name}: uříznuté vpravo`).toBeLessThanOrEqual(g.frame.right + 1);
          expect(sub.top, `${name}: uříznuté nahoře`).toBeGreaterThanOrEqual(g.frame.top - 1);
          expect(sub.bottom, `${name}: uříznuté dole`).toBeLessThanOrEqual(g.frame.bottom + 1);
          const over = g.texts.filter((t) => t.left < sub.right && t.right > sub.left && t.top < sub.bottom && t.bottom > sub.top);
          expect(over.map((t) => t.name), `${name}: text přes podstatnou část`).toEqual([]);
        }
        if (g.file === 'metahuman-likeness-1') {
          // černé pruhy v souboru (do 0,215 a od 0,785 šířky) jsou mimo rámeček
          expect(g.image.left + g.image.w * 0.217, name).toBeLessThanOrEqual(g.frame.left);
          expect(g.image.left + g.image.w * 0.783, name).toBeGreaterThanOrEqual(g.frame.right);
        }
        // texty uvnitř plochy
        for (const t of g.texts) {
          expect(t.left, `${name}: ${t.name}`).toBeGreaterThanOrEqual(g.panel.left);
          expect(t.right, `${name}: ${t.name}`).toBeLessThanOrEqual(g.panel.right);
          expect(t.bottom, `${name}: ${t.name}`).toBeLessThanOrEqual(g.panel.bottom);
        }
      }
    });

    test('úvod: text ani jméno nezakrývají oči, vejde se na první obrazovku', async ({ page }) => {
      await page.goto(OFF);
      await page.evaluate(() => document.fonts.ready);
      const got = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const twin = box('.twin-render');
        return {
          eyes: twin.top + twin.height * 0.56,
          face: twin.left + twin.width * 0.18,
          name: box('#hero-name .big'),
          loop: box('.hero-focus'),
          hero: box('.hero').bottom,
          videoGap: document.querySelector<HTMLElement>('#ukazka')!.offsetTop - box('.hero').bottom,
        };
      });
      expect(got.name.top).toBeGreaterThan(got.eyes);
      // „Dělám …“ je buď vedle obličeje, nebo pod očima
      expect(got.loop.right <= got.face + 60 || got.loop.top > got.eyes).toBe(true);
      expect(got.name.right).toBeGreaterThan(size.width * 0.86);
      expect(Math.abs(got.videoGap)).toBeLessThanOrEqual(1);
      expect(got.hero).toBeLessThanOrEqual(size.height + 1);
    });

    test('křivka se kreslí s posunem, nekříží text a je vidět v mezerách mezi pracemi', async ({ page }) => {
      await page.goto(OFF);
      await page.evaluate(() => document.fonts.ready);
      const layer = page.locator('[data-spline]');
      await expect(layer).toHaveAttribute('data-progress', '0');
      await scrollDown(page);
      await expect(layer).toHaveAttribute('data-progress', '1');
      const got = await page.evaluate(() => {
        const main = document.querySelector('main')!.getBoundingClientRect();
        const rel = (r: DOMRect) => ({ left: r.left - main.left, right: r.right - main.left, top: r.top - main.top, bottom: r.bottom - main.top });
        const texts = [...document.querySelectorAll<HTMLElement>('#ukazka .video-text > *, #prace .works-head h2, #prace .works-all .btn')].flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const rects = el.matches('.btn') ? [el.getBoundingClientRect()] : [...range.getClientRects()];
          return rects.map((r) => ({ name: el.innerText.trim().slice(0, 30), ...rel(r) }));
        });
        const works = [...document.querySelectorAll<HTMLElement>('.work')].map((w) => rel(w.getBoundingClientRect()));
        const hits = new Set<string>();
        const free: { x: number; y: number }[] = [];
        for (const path of document.querySelectorAll('[data-spline] svg > path')) {
          const half = Number(path.getAttribute('stroke-width')) / 2;
          const nums = path.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
          for (let i = 0; i < nums.length; i += 2) {
            const [x, y] = [nums[i], nums[i + 1]];
            if (!works.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)) free.push({ x, y });
            for (const r of texts) if (x + half > r.left && x - half < r.right && y + half > r.top && y - half < r.bottom) hits.add(r.name);
          }
        }
        // mezery mezi řádky prací
        const tops = [...new Set(works.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
        const gaps = tops.slice(1).map((top) => ({ top: Math.max(...works.filter((r) => r.top < top - 2).map((r) => r.bottom)), bottom: top }));
        return {
          hits: [...hits],
          gaps: gaps.map((g) => ({ height: g.bottom - g.top, points: free.filter((p) => p.y > g.top && p.y < g.bottom && p.x > 0 && p.x < main.width).length })),
          alpha: [...document.querySelectorAll('.work')].filter((w) => !getComputedStyle(w).backgroundColor.startsWith('rgb(')).length,
        };
      });
      expect(got.hits, 'křivka kříží text').toEqual([]);
      expect(got.alpha, 'barevná plocha má být neprůhledná (křivka vede za ní)').toBe(0);
      expect(got.gaps.length).toBe(size.width >= 768 ? 6 : 8);
      for (const g of got.gaps) {
        expect(g.height).toBeGreaterThan(40);
        expect(g.points, 'křivka v mezeře není vidět').toBeGreaterThan(5);
      }
    });
  });
}

/** Podíl bodů přímo pod textem (bez okrajů a kulatých rohů štítků), na kterých má písmo menší kontrast než `min`. Písmo se při měření schová. */
async function badPixels(page: Page, selector: string, min: number) {
  const out: { name: string; bad: number; worst: number }[] = [];
  for (const el of await page.locator(selector).all()) {
    if (!(await el.isVisible())) continue;
    const info = await el.evaluate((e) => {
      const c = getComputedStyle(e).color.match(/[\d.]+/g)!.map(Number);
      const range = document.createRange();
      range.selectNodeContents(e);
      const [t, b] = [range.getBoundingClientRect(), e.getBoundingClientRect()];
      const [x, y] = [Math.max(1, Math.ceil(t.left - b.left) + 1), Math.max(1, Math.ceil(t.top - b.top) + 1)];
      const [r, d] = [Math.min(t.right, b.right) - b.left - 2, Math.min(t.bottom, b.bottom) - b.top - 2];
      return {
        area: { x, y, w: Math.floor(r - x), h: Math.floor(d - y) }, name: (e as HTMLElement).innerText.trim().replace(/\s+/g, ' ').slice(0, 40), hex: '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') };
    });
    await el.evaluate((e) => e.setAttribute('data-measured', ''));
    const png = (await el.screenshot({ scale: 'css' })).toString('base64');
    await el.evaluate((e) => e.removeAttribute('data-measured'));
    const colors = await page.evaluate(async ({ data, area }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(area.x, area.y, area.w, area.h).data;
      const step = 4 * Math.max(1, Math.floor(d.length / 4 / 6000));
      const list: string[] = [];
      for (let i = 0; i < d.length; i += step) list.push('#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      return list;
    }, { data: png, area: info.area });
    const ratios = colors.map((c) => contrast(info.hex, c));
    out.push({ name: info.name, bad: ratios.filter((r) => r < min).length / ratios.length, worst: Math.min(...ratios) });
  }
  return out;
}

test('kontrast na barevných plochách a v úvodu (měřeno z vykreslených bodů)', async ({ page }, info) => {
  test.setTimeout(150_000);
  await page.setViewportSize(isPhone(info.project.name) ? PHONES[1] : DESKTOPS[0]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const lang of isPhone(info.project.name) ? [''] : ['', 'en/']) {
    await page.goto(lang + OFF);
    await page.evaluate(() => document.fonts.ready);
    await scrollDown(page);
    // schovat písmo a pevnou lištu, plochy pod nimi zůstanou
    await page.addStyleTag({
      content: `.site-header { visibility: hidden !important; }
        [data-measured], [data-measured] * { color: transparent !important; }`,
    });
    const problems: string[] = [];
    let measured = 0;
    for (const [selector, min] of [
      ['.work h3 .big', 3],
      ['.work .say, .work .small, .work .tag, .work .how-btn', 4.5],
      ['#hero-name .big, .focus-lead, .focus-window', 3],
    ] as const) {
      for (const r of await badPixels(page, selector, min)) {
        measured++;
        if (r.bad > 0.01) problems.push(`${lang || 'cs'} ${r.name}: ${(r.bad * 100).toFixed(1)} % bodů pod ${min} : 1, nejhorší ${r.worst.toFixed(2)}`);
      }
    }
    expect(measured).toBeGreaterThan(60);
    expect(problems, problems.join('\n')).toEqual([]);
  }
});

test('celá plocha práce je odkaz, po klepnutí nic nezůstane zvýrazněné', async ({ page }) => {
  await page.goto(OFF);
  await page.waitForLoadState('load');
  const work = page.locator('[data-work="metahuman-marvelous-substance"]');
  const pic = work.locator('.work-pic');
  await pic.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true }));
  await pic.click({ force: true });
  // plocha práce sahá do krajů okna: myš musí odjet nad jinou část stránky
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.mouse.move(2, 2);
  await page.waitForTimeout(500);
  const left = await work.evaluate((w) => ({
    layer: getComputedStyle(w.querySelector('.how-btn')!, '::before').opacity,
    ring: getComputedStyle(w.querySelector('.how-btn')!).outlineStyle,
  }));
  expect(left).toEqual({ layer: '0', ring: 'none' });
  await pic.click({ force: true });
  await expect(page).toHaveURL(/projects\/metahuman-marvelous-substance\/$/);
});

test('klávesnice: ovladače v pořadí, na práci jeden, vždy vidět a s obrysem', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'jen počítač');
  test.setTimeout(120_000);
  await page.setViewportSize(DESKTOPS[0]);
  await page.goto(OFF);
  await page.waitForLoadState('load');
  const seen: string[] = [];
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return null;
      const ring = (e: Element) => getComputedStyle(e).outlineStyle !== 'none';
      return {
        name: el.getAttribute('aria-label') ?? el.innerText.trim().replace(/\s+/g, ' '),
        ring: ring(el) || [...el.querySelectorAll('.how-btn, .play')].some(ring),
      };
    });
    if (!at) break;
    expect(at.ring, at.name).toBe(true);
    // stránka se k ovladači plynule doposune
    await expect(page.locator(':focus'), at.name).toBeInViewport({ timeout: 3000 });
    seen.push(at.name);
    if (at.name === 'Zdrojový kód') break;
  }
  const works = ['Kosmetické lahvičky', 'Muž s kuší', 'OP-1', '911', 'Kočka z paprsků', 'Muž s pochodní', 'Digitální dvojník', 'Proudy látky', 'Les v ranní mlze'];
  const order = [
    'Přeskočit na obsah', 'Martin Luskač – na úvod', 'Práce', 'Kontakt', 'Jazyk – angličtina (English)', 'Prohlédnout práce', 'Pustit video',
    ...works.map((w) => `Jak vznikla práce: ${w}`),
    'Další projekty', 'Jak vzniká EZDraft', 'LINES', 'm.luskac.95@gmail.com', 'Stáhnout CV', 'Všechny práce', 'Zdrojový kód',
  ];
  const found = order.map((n) => seen.indexOf(n));
  expect(found, seen.join(' | ')).not.toContain(-1);
  expect(found).toEqual([...found].sort((a, b) => a - b));
  expect(seen.filter((n) => n.startsWith('Jak vznikla práce'))).toHaveLength(works.length);
});

test('„Pustit video“ dojede k videu a spustí ho', async ({ page }) => {
  await page.goto(OFF);
  await page.waitForLoadState('load');
  await expect(page.locator('#ukazka iframe')).toHaveCount(0);
  await page.getByRole('link', { name: 'Pustit video', exact: true }).click();
  await expect(page.locator('#ukazka iframe')).toBeInViewport({ timeout: 8000 });
});

test('omezený pohyb: nic skryté ani posunuté, lišta stojí, křivka není', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(OFF);
  await page.waitForLoadState('load');
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const got = await page.evaluate(() => ({
    hidden: [...document.querySelectorAll<HTMLElement>('[data-reveal], .work img')].filter(
      (el) => el.getClientRects().length && (getComputedStyle(el).opacity !== '1' || getComputedStyle(el).transform !== 'none'),
    ).length,
    head: Math.round(document.querySelector('.site-header')!.getBoundingClientRect().top),
    curve: document.querySelector<HTMLElement>('[data-spline]')!.hidden,
    scale: getComputedStyle(document.querySelector('[data-reel]')!).scale,
  }));
  expect(got).toEqual({ hidden: 0, head: 0, curve: true, scale: 'none' });
});
