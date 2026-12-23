/**
 * Portrét, který se dívá na návštěvníka (GazePortrait.astro, src/scripts/gaze.ts).
 * Běží proti samostatnému testovacímu buildu s malým vygenerovaným atlasem:
 *   node scripts/gaze-test-build.mjs
 * Barva snímku nese jeho polohu v mřížce, takže se čte přímo to, co je na canvasu.
 */
import { test, expect, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve-cv-gaze.mjs';

const DIST = fileURLToPath(new URL('../.astro/gaze-test/dist', import.meta.url));
const FRAME = '.gaze-frame';
const CENTER = { col: 4, row: 2 };

let server: Awaited<ReturnType<typeof serve>>;
test.beforeAll(async () => {
  if (!existsSync(DIST)) throw new Error('Chybí testovací build: node scripts/gaze-test-build.mjs');
  server = await serve(DIST);
});
test.afterAll(async () => server?.close());

const isMobile = (name: string) => name === 'android';

function watch(page: Page) {
  const errors: string[] = [];
  const gaze: string[] = [];
  page.on('console', (m) => {
    // jiná varování vyvolává čtení canvasu v testu (willReadFrequently)
    if (m.type() === 'error' || m.text().startsWith('[pohled]')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/\/gaze[^/]*\//.test(new URL(r.url()).pathname.replace('/lab/gaze/', '/'))) gaze.push(r.url());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return { errors, gaze };
}

async function open(page: Page, variant: 'atlas' | 'static', touch = false) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number }[]) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'hover', value: 'none' },
        { name: 'pointer', value: 'coarse' },
      ],
    });
  }
  await page.goto(`${server.url}lab/gaze/${variant}/`);
  await page.waitForLoadState('load');
}

/** Posune stránku tak, aby střed portrétu byl v daném podílu výšky okna. */
const place = (page: Page, at: number) =>
  page.locator(FRAME).evaluate((el, part) => {
    const r = el.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r.top + r.height / 2 - window.innerHeight * part, behavior: 'instant' });
  }, at);

const ready = (page: Page) => expect(page.locator(FRAME)).toHaveAttribute('data-gaze-state', 'ready', { timeout: 20_000 });

/** Co je na canvasu (podle barvy středu) a co hlásí skript. */
const look = (page: Page) =>
  page.locator(FRAME).evaluate((el) => {
    const c = el.querySelector('canvas')!;
    const [r, g, b] = c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data;
    return {
      col: Math.round((r - 20) / 25),
      row: Math.round((g - 20) / 45),
      blink: b > 130,
      says: (el as HTMLElement).dataset.gazeFrame,
      blinks: Number((el as HTMLElement).dataset.gazeBlinks ?? 0),
      width: c.width,
    };
  });

const cls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);

test.describe('portrét s atlasem', () => {
  test('počítač: pohled jde za kurzorem, po klidu se vrátí, mrkne a utichne', async ({ page }, info) => {
    test.skip(isMobile(info.project.name), 'jen desktop');
    const { errors, gaze } = watch(page);
    await open(page, 'atlas');
    await page.waitForTimeout(800);
    expect(gaze.filter((u) => /gaze-[ls]\.webp/.test(u)), 'atlas se má načíst až v blízkosti portrétu').toEqual([]);
    await place(page, 0.5);
    await ready(page);
    expect(gaze.filter((u) => /gaze-[ls]\.webp/.test(u)), 'stahuje se jen jeden atlas').toHaveLength(1);

    const box = (await page.locator(FRAME).boundingBox())!;
    const cy = box.y + box.height / 2;
    const vw = page.viewportSize()!.width;
    const at = async (x: number, y: number) => {
      // kurzor se pořád trochu hýbe, aby se pohled nevrátil na návštěvníka
      for (let i = 0; i < 12; i++) {
        await page.mouse.move(x + (i % 2), y);
        await page.waitForTimeout(80);
      }
      return look(page);
    };
    const left = await at(10, cy);
    const right = await at(vw - 10, cy);
    const up = await at(box.x + box.width / 2, 5);
    expect(left, 'kurzor vlevo').toMatchObject({ col: 0, row: CENTER.row, says: '0,2' });
    expect(right, 'kurzor vpravo').toMatchObject({ col: 8, row: CENTER.row, says: '8,2' });
    expect(up, 'kurzor nahoře').toMatchObject({ col: CENTER.col, row: 0, says: '4,0' });

    // bez pohybu zpět na návštěvníka a přitom mrkne
    await expect(page.locator(FRAME)).toHaveAttribute('data-gaze-frame', '4,2', { timeout: 5000 });
    await expect.poll(async () => (await look(page)).blinks, { timeout: 5000 }).toBeGreaterThan(0);
    // do 5 s od posledního pohybu je klid (WCAG 2.2.2)
    await page.waitForTimeout(5200);
    const still = await look(page);
    await page.waitForTimeout(1500);
    expect(await look(page), 'portrét se bez pohybu návštěvníka pořád hýbe').toEqual(still);
    expect(still).toMatchObject({ ...CENTER, blink: false });
    expect(await cls(page), 'posun rozvržení').toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('telefon: menší atlas, pohled podle polohy portrétu a za prstem, posun nic nebrzdí', async ({ page }, info) => {
    test.skip(!isMobile(info.project.name), 'jen telefon');
    const { errors } = watch(page);
    await open(page, 'atlas', true);
    await place(page, 0.5);
    await ready(page);
    expect((await look(page)).width, 'telefon má dostat menší atlas').toBe(320);
    await expect.poll(async () => (await look(page)).row, { message: 'uprostřed na návštěvníka' }).toBe(CENTER.row);
    await place(page, 0.95);
    await expect.poll(async () => (await look(page)).row, { message: 'dole vzhůru k textu' }).toBeLessThan(CENTER.row);
    await place(page, 0.05);
    await expect.poll(async () => (await look(page)).row, { message: 'nahoře dolů' }).toBeGreaterThan(CENTER.row);

    // prst na portrétu: pohled jde za ním a stránka se přitom normálně posouvá
    await place(page, 0.5);
    const cdp = await page.context().newCDPSession(page);
    const box = (await page.locator(FRAME).boundingBox())!;
    const x0 = box.x + 6;
    const y0 = box.y + box.height * 0.8;
    const point = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x0, y0) });
    await expect.poll(async () => (await look(page)).col, { message: 'prst vlevo', intervals: [50] }).toBeLessThan(2);
    const before = await page.evaluate(() => window.scrollY);
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x0, y0 - i * 20) });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect
      .poll(() => page.evaluate(() => window.scrollY), { message: 'tah prstem po portrétu neposunul stránku' })
      .toBeGreaterThan(before + 100);
    await expect.poll(async () => (await look(page)).col, { message: 'po zvednutí prstu zpět' }).toBe(CENTER.col);
    expect(await cls(page), 'posun rozvržení').toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('s prefers-reduced-motion zůstane obrázek a atlas se nestahuje', async ({ page }) => {
    const { errors, gaze } = watch(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'atlas');
    await place(page, 0.5);
    await page.waitForTimeout(1500);
    await expect(page.locator(FRAME)).toHaveAttribute('data-gaze-state', 'static');
    await expect(page.locator(`${FRAME} canvas`)).toHaveCSS('opacity', '0');
    await expect(page.locator(`${FRAME} img`)).toHaveCSS('opacity', '1');
    expect(gaze.filter((u) => /gaze-[ls]\.webp/.test(u))).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('je vidět statický obrázek s popiskem', async ({ page }) => {
      await page.goto(`${server.url}lab/gaze/atlas/`);
      await page.locator(FRAME).scrollIntoViewIfNeeded();
      await expect(page.locator(`${FRAME} img`)).toHaveCSS('opacity', '1');
      await expect(page.locator(`${FRAME} canvas`)).toHaveCSS('opacity', '0');
      await expect(page.locator('.gaze figcaption')).toContainText('MetaHuman, ne fotografie');
    });
  });
});

test('bez manifestu: statický render, žádný skript, dotaz na atlas ani chyba', async ({ page }) => {
  const { errors, gaze } = watch(page);
  await open(page, 'static');
  await place(page, 0.5);
  const img = page.locator(`${FRAME} img`);
  await expect(img).toHaveAttribute('src', '/portfolio2/images/projects/metahuman-likeness-1.webp');
  await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(1385);
  await expect(img).toHaveCSS('opacity', '1');
  await expect(page.locator(`${FRAME} canvas`)).toHaveCount(0);
  await expect(page.locator(FRAME)).not.toHaveAttribute('data-gaze', /.*/);
  const box = (await page.locator(FRAME).boundingBox())!;
  expect(box.width / box.height, 'poměr stran 4 : 5').toBeCloseTo(0.8, 2);
  await page.waitForTimeout(500);
  expect(gaze).toEqual([]);
  expect(await cls(page), 'posun rozvržení').toBe(0);
  expect(errors, errors.join('\n')).toEqual([]);
});
