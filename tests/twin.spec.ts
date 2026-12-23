/**
 * Digitální dvojník v úvodu (src/components/Twin.astro): statický render jako největší prvek
 * první obrazovky, přednačtený, nezvětšený nad své rozlišení, bez černých pruhů a s poctivým popisem.
 */
import { test, expect, type Page } from '@playwright/test';

const RENDER = /\/images\/twin-render\.webp$/;
const IMG = '#uvod [data-twin] img';

async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp: string; __cls: number };
    w.__lcp = '';
    w.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { url: string; element?: Element }[]) w.__lcp = e.url || (e.element?.tagName ?? '?');
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

test.describe('dvojník v úvodu: statický render', () => {
  for (const lang of ['', 'en/']) {
    test(`/${lang}: LCP je render, stahuje se přednostně, CLS 0, žádná 3D scéna v úvodu`, async ({ page }) => {
      await watch(page);
      const order: string[] = [];
      page.on('request', (r) => order.push(new URL(r.url()).pathname));
      await page.goto(lang);
      await page.waitForLoadState('load');
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => (window as unknown as { __lcp: string }).__lcp), 'největší prvek není render').toMatch(RENDER);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);

      const head = page.locator('head link[rel="preload"][as="image"]');
      await expect(head).toHaveCount(1);
      await expect(head).toHaveAttribute('href', RENDER);
      await expect(head).toHaveAttribute('fetchpriority', 'high');
      await expect(page.locator(IMG)).toHaveAttribute('fetchpriority', 'high');
      expect(order.filter((p) => RENDER.test(p)), 'render se má stáhnout jednou').toHaveLength(1);
      // 3D modul nesmí renderu ubírat síť: začíná až po něm
      const three = order.findIndex((p) => /\/engine[.\w-]*\.js$/.test(p));
      if (three >= 0) expect(three).toBeGreaterThan(order.findIndex((p) => RENDER.test(p)));

      await expect(page.locator('#uvod canvas, #uvod [data-model-slot]')).toHaveCount(0);
      const alt = (await page.locator(IMG).getAttribute('alt'))!;
      expect(alt).toMatch(lang ? /3D render.*not a photograph/ : /3D render.*ne fotografie/);
    });
  }

  test('nezvětšuje se nad skutečné rozlišení, zůstane čtvercový, celá tvář je v rámu', async ({ page }) => {
    const start = page.viewportSize()!;
    const sizes = [start, { width: 360, height: 640 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }];
    await page.goto('');
    for (const size of sizes) {
      await page.setViewportSize(size);
      await page.waitForTimeout(150);
      const g = await page.locator(IMG).evaluate((i: HTMLImageElement) => {
        const r = i.getBoundingClientRect();
        const f = document.querySelector('.hero-frame')!.getBoundingClientRect();
        return {
          natural: i.naturalWidth,
          w: r.width,
          h: r.height,
          // tvář: od ucha po nos, od vlasů po bradu (podíl obrázku)
          left: r.left + r.width * 0.18 - f.left,
          right: f.right - (r.left + r.width * 0.81),
          top: r.top + r.height * 0.1 - f.top,
          bottom: f.bottom - (r.top + r.height * 0.95),
          mask: getComputedStyle(i).maskImage,
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      const name = `${size.width}×${size.height}`;
      expect(g.w, `${name}: zvětšený obrázek`).toBeLessThanOrEqual(g.natural);
      expect(g.w, `${name}: obrázek je příliš malý`).toBeGreaterThan(110);
      expect(Math.abs(g.w - g.h), `${name}: zkreslený obrázek`).toBeLessThan(1);
      for (const side of ['left', 'right', 'top', 'bottom'] as const) expect(g[side], `${name}: tvář je uříznutá (${side})`).toBeGreaterThanOrEqual(0);
      expect(g.mask).toContain('gradient');
      expect(g.overflowX, `${name}: vodorovný posuvník`).toBeLessThanOrEqual(0);
    }
  });

  test('zdrojový obrázek nemá po stranách černé pruhy', async ({ page }) => {
    await page.goto('');
    const edges = await page.locator(IMG).evaluate(async (i: HTMLImageElement) => {
      await i.decode();
      const c = document.createElement('canvas');
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const ctx = c.getContext('2d')!;
      // průhledný snímek ze zkušebny má za sebou pozadí rámu, černé pruhy zůstanou černé
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(i, 0, 0);
      const mean = (x: number) => {
        const d = ctx.getImageData(x, 0, 4, 400).data;
        let s = 0;
        for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2];
        return s / (d.length / 4) / 3;
      };
      return [mean(0), mean(c.width - 4)];
    });
    for (const e of edges) expect(e).toBeGreaterThan(5);
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('render je vidět', async ({ page }) => {
      await page.goto('');
      await expect(page.locator(IMG)).toBeVisible();
      await expect(page.locator(IMG)).toHaveCSS('opacity', '1');
    });
  });
});
