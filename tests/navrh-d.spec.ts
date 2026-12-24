/**
 * Návrh D (/navrhy/d/): telefon 360 a 390 px, počítač 1440 px.
 * Bez vodorovného posunu, neoříznuté nadpisy, CLS 0, čistá konzole, klávesnice, omezený pohyb,
 * křivka mimo texty a jméno mimo oči.
 */
import { expect, test, type Page } from '@playwright/test';

const URL_D = 'navrhy/d/?3d=off';
const PHONES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
];
const DESKTOP = { width: 1440, height: 900 };
const sizes = (project: string) => (project === 'android' ? PHONES : [DESKTOP]);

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
      await new Promise((r) => setTimeout(r, 120));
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

test('rozvržení: nic nepřeteče, nadpisy celé, posun rozvržení 0, konzole čistá', async ({ page }, info) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    (window as any).__cls = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as any[])
        (window as any).__cls.push([e.value, ...e.sources.map((s: any) => s.node?.className || s.node?.nodeName)].join(' '));
    }).observe({ type: 'layout-shift', buffered: true });
  });
  for (const size of sizes(info.project.name)) {
    await test.step(`${size.width} px`, async () => {
      await page.setViewportSize(size);
      await page.goto(URL_D);
      await page.evaluate(() => document.fonts.ready);
      await scrollDown(page);
      const got = await page.evaluate(() => {
        const W = document.documentElement.clientWidth;
        return {
          overflow: document.documentElement.scrollWidth - W,
          cut: [...document.querySelectorAll<HTMLElement>('.big')].flatMap((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const b = range.getBoundingClientRect();
            return b.left < 0 || b.right > W ? [`${el.textContent}: ${b.left} až ${b.right}`] : [];
          }),
          wide: getComputedStyle(document.querySelector('.big')!).fontStretch,
          font: document.fonts.check("900 20px 'Roboto Flex Wide'"),
          cls: (window as any).__cls,
        };
      });
      expect(got.overflow).toBeLessThanOrEqual(0);
      expect(got.cut).toEqual([]);
      expect(got.wide).toBe('151%');
      expect(got.font).toBe(true);
      expect(got.cls).toEqual([]);
    });
  }
  expect(errors).toEqual([]);
});

test('úvod: text ani jméno nezakrývají oči, vejde se na první obrazovku', async ({ page }, info) => {
  for (const size of sizes(info.project.name)) {
    await page.setViewportSize(size);
    await page.goto(URL_D);
    const got = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const twin = box('.twin-render');
      return {
        eyes: twin.top + twin.height * 0.56,
        face: [twin.left + twin.width * 0.18, twin.right],
        name: box('.hero-name'),
        loop: box('.hero-focus'),
        nameRight: box('.hero-name .ln:last-child').right,
        hero: box('.hero').bottom,
        videoGap: document.querySelector<HTMLElement>('#video')!.offsetTop - box('.hero').bottom,
      };
    });
    expect(got.name.top).toBeGreaterThan(got.eyes);
    // „Dělám …“ je buď vedle obličeje, nebo pod očima
    expect(got.loop.right <= got.face[0] + 60 || got.loop.top > got.eyes).toBe(true);
    expect(got.nameRight).toBeGreaterThan(size.width * 0.88);
    expect(Math.abs(got.videoGap)).toBeLessThanOrEqual(1);
    expect(got.hero).toBeLessThanOrEqual(size.height + 1);
  }
});

test('práce: na telefonu celá šířka a aspoň 70 % výšky, celá plocha je odkaz', async ({ page }, info) => {
  for (const size of sizes(info.project.name)) {
    await page.setViewportSize(size);
    await page.goto(URL_D);
    const works = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.work')].map((w) => {
        const pic = w.querySelector<HTMLElement>('.work-pic')!;
        return { w: pic.offsetWidth, h: w.offsetHeight, radius: getComputedStyle(pic).borderRadius };
      }),
    );
    expect(works).toHaveLength(9);
    for (const w of works) {
      expect(w.radius).toBe('0px');
      if (info.project.name !== 'android') continue;
      expect(w.w).toBe(size.width);
      expect(w.h).toBeGreaterThanOrEqual(size.height * 0.7 - 1);
    }
  }
  const pic = page.locator('.work-pic').nth(1);
  await pic.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await pic.click({ force: true });
  await expect(page).toHaveURL(/projects\/metahuman-marvelous-substance\/$/);
});

test('křivka se kreslí s posunem a nikde nekříží text', async ({ page }, info) => {
  for (const size of sizes(info.project.name)) {
    await page.setViewportSize(size);
    await page.goto(URL_D);
    const layer = page.locator('[data-d-spline]');
    await expect(layer).toHaveAttribute('data-progress', '0');
    await scrollDown(page);
    await expect(layer).toHaveAttribute('data-progress', '1');
    const hits = await page.evaluate(() => {
      const origin = document.querySelector('main')!.getBoundingClientRect();
      const wide = innerWidth >= 768;
      const texts = [...document.querySelectorAll<HTMLElement>('#video :is(h2, p), #prace :is(h2, h3, p, .btn)')]
        .filter((el) => !(wide && el.closest('.work--over')))
        .flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].map((r) => ({ name: el.innerText.trim().slice(0, 30), r }));
        });
      const out = new Set<string>();
      for (const path of document.querySelectorAll('[data-d-spline] mask ~ path, [data-d-spline] svg > path')) {
        const half = Number(path.getAttribute('stroke-width')) / 2;
        const nums = path.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
        for (let i = 0; i < nums.length; i += 2) {
          const x = nums[i];
          const y = nums[i + 1];
          for (const { name, r } of texts) {
            if (
              x + half > r.left - origin.left &&
              x - half < r.right - origin.left &&
              y + half > r.top - origin.top &&
              y - half < r.bottom - origin.top
            )
              out.add(name);
          }
        }
      }
      return [...out];
    });
    expect(hits, `${size.width} px`).toEqual([]);
  }
});

test('lišta při posunu dolů odjede, nahoru se vrátí a fokus ji ukáže', async ({ page }) => {
  await page.goto(URL_D);
  const head = page.locator('[data-d-head]');
  const top = () => head.evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  const to = (y: number) => page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y);
  expect(await top()).toBe(64);
  await to(900);
  await expect.poll(top).toBeLessThanOrEqual(0);
  await to(700);
  await expect.poll(top).toBe(64);
  await to(1200);
  await expect.poll(top).toBeLessThanOrEqual(0);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await head.locator('a:visible').first().focus();
  await expect.poll(top).toBe(64);
});

test('klávesnice: všechny ovladače v pořadí, vidět a s obrysem', async ({ page }, info) => {
  test.skip(info.project.name === 'android', 'jen počítač');
  await page.setViewportSize(DESKTOP);
  await page.goto(URL_D);
  await page.waitForLoadState('load');
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return null;
      const ring = (p?: string) => getComputedStyle(el, p).outlineStyle !== 'none';
      return {
        name: el.innerText.trim().replace(/\s+/g, ' '),
        ring: ring() || ring('::after') || !!el.querySelector('.play'),
      };
    });
    if (!at) break;
    expect(at.ring, at.name).toBe(true);
    // stránka se k ovladači plynule doposune
    await expect(page.locator(':focus'), at.name).toBeInViewport({ timeout: 3000 });
    seen.push(at.name);
    if (at.name === 'D') break;
  }
  const order = ['Přeskočit na obsah', 'Práce', 'Prohlédnout práce', 'Pustit video', 'Kosmetické lahvičky', 'Proudy látky',
    'Další projekty', 'LINES', 'm.luskac.95@gmail.com', 'Stáhnout CV', 'Všechny práce', 'D'];
  const found = order.map((n) => seen.indexOf(n));
  expect(found, seen.join(' | ')).not.toContain(-1);
  expect(found).toEqual([...found].sort((a, b) => a - b));
});

test('„Pustit video“ dojede k videu a spustí ho', async ({ page }) => {
  await page.goto(URL_D);
  await page.waitForLoadState('load');
  await expect(page.locator('#video iframe')).toHaveCount(0);
  await page.getByRole('link', { name: 'Pustit video', exact: true }).click();
  await expect(page.locator('#video iframe')).toBeInViewport({ timeout: 8000 });
});

test('omezený pohyb: nic skryté, lišta stojí, křivka není', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL_D);
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const got = await page.evaluate(() => ({
    hidden: [...document.querySelectorAll<HTMLElement>('[data-reveal], .work img')].filter(
      (el) => getComputedStyle(el).opacity !== '1' || getComputedStyle(el).transform !== 'none',
    ).length,
    head: Math.round(document.querySelector('[data-d-head]')!.getBoundingClientRect().top),
    curve: document.querySelector<HTMLElement>('[data-d-spline]')!.hidden,
    scale: getComputedStyle(document.querySelector('[data-reel]')!).scale,
  }));
  expect(got).toEqual({ hidden: 0, head: 0, curve: true, scale: 'none' });
});

test('noindex, D v přepínači návrhů a v rozcestníku, mimo hlavní web', async ({ page, request }) => {
  await page.goto(URL_D);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('.nav-navrhy a')).toHaveText(['A', 'B', 'C', 'D']);
  for (const v of ['a', 'b', 'c']) expect(await (await request.get(`navrhy/${v}/`)).text()).toContain('<a href="../d/">D</a>');
  expect(await (await request.get('navrhy/')).text()).toContain('href="d/"');
  expect(await (await request.get('./')).text()).not.toContain('navrhy');
});
