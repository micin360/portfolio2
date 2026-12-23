import { expect, test, type Page } from '@playwright/test';

/**
 * Testy 3D vrstvy na zkušební stránce. Headless Chromium v CI kreslí WebGL softwarově,
 * takže testy nestojí na výkonu ani na přesných barvách: ověřují stavy, počet canvasů,
 * stabilitu rozvržení, že se vůbec něco nakreslilo, že smyčka stojí, kde má, a úklid.
 */

/**
 * Relativně k baseURL z playwright.config.ts (…/portfolio2/). Headless Chromium v CI kreslí
 * WebGL softwarově, a to modul ve výchozím stavu odmítá (statický obsah) – `?3d=software`
 * vykreslení vynutí. `slots=` připojí jen vybraná místa (méně kompilace shaderů v CI).
 */
const LAB = 'lab/3d/?3d=software';
const LAB_HERO = 'lab/3d/?3d=software&slots=hero';
const SLOTS = ['hero', 'feature', 'outro'] as const;
type Slot = (typeof SLOTS)[number];

/** Hlášky ovladače GPU / prohlížeče, ne naší stránky (softwarové WebGL v CI). */
const DRIVER_NOISE = [/GPU stall due to ReadPixels/i, /swiftshader/i, /^\[\.WebGL-/, /GroupMarkerNotSet/i];

const slot = (page: Page, name: Slot) => page.locator(`[data-lab-slot="${name}"]`);

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    const type = msg.type();
    if (type !== 'error' && type !== 'warning') return;
    const text = msg.text();
    if (DRIVER_NOISE.some((re) => re.test(text))) return;
    problems.push(`${type}: ${text}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

/**
 * Měřicí sondy vložené před načtením stránky:
 *  - WebGL kontexty s preserveDrawingBuffer, aby šel obsah canvasu přečíst kdykoli,
 *  - počítadlo draw callů pro každé místo zvlášť (podle data-slot-canvas),
 *  - součet layout shiftů (CLS).
 */
async function installProbes(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __draws: Record<string, number>; __cls: number };
    w.__draws = {};
    w.__cls = 0;
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attrs?: unknown) {
      if (type === 'webgl2' || type === 'webgl') {
        attrs = { ...((attrs as object) ?? {}), preserveDrawingBuffer: true };
      }
      return (originalGetContext as (this: HTMLCanvasElement, t: string, a?: unknown) => RenderingContext | null).call(
        this,
        type,
        attrs,
      );
    } as unknown as typeof HTMLCanvasElement.prototype.getContext;

    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const original = proto[name];
      if (typeof original !== 'function') continue;
      proto[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        const canvas = this.canvas as HTMLCanvasElement;
        const key = canvas.getAttribute?.('data-slot-canvas') ?? 'other';
        w.__draws[key] = (w.__draws[key] ?? 0) + 1;
        return original.apply(this, args);
      };
    }

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) w.__cls += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

async function waitForStates(page: Page, state: string, names: readonly Slot[] = SLOTS): Promise<void> {
  for (const name of names) {
    await expect(slot(page, name)).toHaveAttribute('data-slot-state', state, { timeout: 60_000 });
  }
}

const resetDraws = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __draws: Record<string, number> }).__draws = {};
  });
const draws = (page: Page) =>
  page.evaluate(() => ({ ...(window as unknown as { __draws: Record<string, number> }).__draws }));

/** Rozptyl jasu nakreslených pixelů – jednobarevná plocha = nic se nenakreslilo. */
async function luminanceRange(page: Page, name: Slot): Promise<number> {
  return page.evaluate((n) => {
    const source = document.querySelector<HTMLCanvasElement>(`[data-lab-slot="${n}"] canvas`);
    if (!source) return 0;
    const probe = document.createElement('canvas');
    probe.width = probe.height = 48;
    const ctx = probe.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(source, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    let min = 255;
    let max = 0;
    let opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0) opaque++;
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (l < min) min = l;
      if (l > max) max = l;
    }
    return opaque === 0 ? 0 : max - min;
  }, name);
}

test.describe('3D vrstva – zkušební stránka', () => {
  // Softwarové WebGL v CI je pomalé (hlavně kompilace shaderů) – testy nestojí na rychlosti.
  test.describe.configure({ timeout: 240_000 });

  test('stavy, jeden canvas, rozvržení, obsah, smyčka jen ve viewportu, dispose a nové připojení', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await installProbes(page);
    await page.goto(LAB);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const before = await Promise.all(SLOTS.map((n) => slot(page, n).boundingBox()));
    await waitForStates(page, 'placeholder');

    // právě jeden canvas, správné atributy, vyplňuje kontejner, rozvržení se nepohnulo
    for (const [i, name] of SLOTS.entries()) {
      const container = slot(page, name);
      const canvas = container.locator('canvas');
      await expect(canvas).toHaveCount(1);
      await expect(canvas).toHaveAttribute('aria-hidden', 'true');
      expect(await canvas.getAttribute('tabindex')).toBeNull();
      const style = await canvas.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { position: cs.position, touchAction: cs.touchAction };
      });
      expect(style.position).toBe('absolute');
      expect(style.touchAction).toBe('pan-y');

      const box = await container.boundingBox();
      const canvasBox = await canvas.boundingBox();
      expect(box).toEqual(before[i]);
      expect(Math.abs((canvasBox?.width ?? 0) - (box?.width ?? 0))).toBeLessThan(1.5);
      expect(Math.abs((canvasBox?.height ?? 0) - (box?.height ?? 0))).toBeLessThan(1.5);
    }

    // něco je opravdu nakreslené (ne jednolitá plocha)
    for (const name of SLOTS) {
      await slot(page, name).scrollIntoViewIfNeeded();
      await expect.poll(() => luminanceRange(page, name), { timeout: 15_000 }).toBeGreaterThan(12);
    }
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBe(0);

    // smyčka běží jen u místa ve viewportu: nahoře je vidět hero, outro je daleko pod ohybem
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    const hero = await slot(page, 'hero').boundingBox();
    if (!hero) throw new Error('hero nemá rozměry');
    const vh = page.viewportSize()?.height ?? 800;
    const y = Math.min(vh - 20, hero.y + hero.height / 2);
    await resetDraws(page);
    for (let i = 0; i <= 10; i++) {
      await page.mouse.move(hero.x + hero.width * (0.2 + i * 0.06), y, { steps: 4 });
      await page.waitForTimeout(120);
    }
    const counts = await draws(page);
    expect(counts.hero ?? 0).toBeGreaterThan(0);
    expect(counts.outro ?? 0).toBe(0);

    // dispose() odstraní canvas, opakované mountSlot nenechá dva canvasy
    const feature = slot(page, 'feature');
    await page.evaluate(() => {
      const lab = (window as unknown as { __lab3d: { handles: Record<string, { dispose(): void } | null> } }).__lab3d;
      lab.handles.feature?.dispose();
    });
    await expect(feature.locator('canvas')).toHaveCount(0);
    await expect(feature).not.toHaveAttribute('data-slot-state', /.+/);
    await page.evaluate(async () => {
      const lab = (window as unknown as { __lab3d: { mount(n: string): Promise<unknown> } }).__lab3d;
      await Promise.all([lab.mount('feature'), lab.mount('feature'), lab.mount('feature')]);
    });
    await expect(feature).toHaveAttribute('data-slot-state', 'placeholder', { timeout: 60_000 });
    await expect(feature.locator('canvas')).toHaveCount(1);

    expect(problems).toEqual([]);
  });

  test('prefers-reduced-motion: jeden statický snímek, žádná smyčka', async ({ page }) => {
    const problems = watchConsole(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installProbes(page);
    await page.goto(LAB_HERO);
    await waitForStates(page, 'placeholder', ['hero']);
    await expect.poll(() => luminanceRange(page, 'hero'), { timeout: 15_000 }).toBeGreaterThan(12);

    await page.waitForTimeout(500);
    await resetDraws(page);
    await page.mouse.move(200, 200);
    await page.mouse.move(400, 300);
    await page.waitForTimeout(1500);
    const counts = await draws(page);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(0);
    expect(problems).toEqual([]);
  });

  test('bez WebGL: stav unsupported, žádný canvas a žádná chyba', async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/i.test(type)) return null;
        return (original as (this: HTMLCanvasElement, t: string, ...r: unknown[]) => RenderingContext | null).call(
          this,
          type,
          ...rest,
        );
      } as unknown as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.goto(LAB);
    await waitForStates(page, 'unsupported');
    for (const name of SLOTS) await expect(slot(page, name).locator('canvas')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('softwarové WebGL bez ?3d=software: statický obsah (unsupported) bez chyby', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('lab/3d/');
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      return !/swiftshader|llvmpipe|softpipe|software|basic render|warp/i.test(renderer);
    });
    test.skip(gpu, 'prohlížeč má grafickou kartu – výchozí chování je vykreslit scénu');
    await waitForStates(page, 'unsupported');
    for (const name of SLOTS) await expect(slot(page, name).locator('canvas')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('svislé posouvání dotykem nad canvasem funguje', async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== 'chromium', 'dotyk přes CDP je jen v Chromiu');
    test.skip(!testInfo.project.use.hasTouch, 'projekt bez dotyku');
    const problems = watchConsole(page);
    await page.goto(LAB_HERO);
    await waitForStates(page, 'placeholder', ['hero']);
    const cdp = await page.context().newCDPSession(page);

    /** Táhne prstem svisle nahoru (obsah jede nahoru = posun dolů) a vrátí změnu scrollY. */
    const swipe = async (x: number, y: number, distance: number): Promise<number> => {
      const before = await page.evaluate(() => window.scrollY);
      const point = (py: number) => [{ x: Math.round(x), y: Math.round(py), id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(y) });
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y - (distance * i) / steps) });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(400);
      return (await page.evaluate(() => window.scrollY)) - before;
    };

    // kontrola, že gesto v tomhle prohlížeči vůbec posouvá (nad textem bez canvasu)
    await page.evaluate(() => window.scrollTo(0, 0));
    const vh = page.viewportSize()?.height ?? 800;
    const intro = await page.locator('.lab-intro').boundingBox();
    if (!intro) throw new Error('chybí úvod zkušebny');
    expect(await swipe(intro.x + 20, Math.min(vh - 40, intro.y + intro.height - 10), 200)).toBeGreaterThan(50);

    // totéž nad canvasem hero
    const hero = slot(page, 'hero');
    await hero.scrollIntoViewIfNeeded();
    const box = await hero.boundingBox();
    if (!box) throw new Error('hero nemá rozměry');
    const startY = Math.min(vh - 40, box.y + box.height * 0.75);
    expect(await swipe(box.x + box.width / 2, startY, 260)).toBeGreaterThan(80);
    expect(problems).toEqual([]);
  });

  test('přehled výkonu jen s ?perf=1: čísla u místa, žádná kompilace v prvním snímku', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('lab/3d/?3d=software&slots=hero&perf=1');
    await waitForStates(page, 'placeholder', ['hero']);
    const panel = page.locator('[data-perf-panel="hero"]');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('data-first-frame-ms', /^\d+$/, { timeout: 10_000 });
    await expect(panel).toContainText('DPR');
    await expect(panel).toContainText('start → 1. snímek');
    // všechny shadery předem zkompilované (jinak první snímek blokuje hlavní vlákno)
    await expect(panel).toHaveAttribute('data-first-frame-programs', '0');
    // ostatní místa se nepřipojila, přehled mají jen připojená
    await expect(page.locator('[data-perf-panel]')).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test('bez ?perf=1 se přehled ani jeho modul nenačte', async ({ page }) => {
    const problems = watchConsole(page);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(LAB_HERO);
    await waitForStates(page, 'placeholder', ['hero']);
    await page.waitForTimeout(500);
    await expect(page.locator('[data-perf-panel]')).toHaveCount(0);
    expect(requests.filter((u) => /\/perf\.[\w-]+\.js/.test(u))).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('úroveň kvality podle vstupu: telefon = touch, počítač = desktop, ?quality= ji přepíše', async ({
    page,
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'emulace médií přes CDP je jen v Chromiu');
    const problems = watchConsole(page);
    const touch = !!testInfo.project.use.hasTouch;
    if (touch) {
      // jako skutečný telefon: hover: none, pointer: coarse
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'hover', value: 'none' },
          { name: 'any-hover', value: 'none' },
          { name: 'pointer', value: 'coarse' },
          { name: 'any-pointer', value: 'coarse' },
        ],
      });
    }
    await page.goto(LAB_HERO);
    await waitForStates(page, 'placeholder', ['hero']);
    await expect(slot(page, 'hero')).toHaveAttribute('data-slot-quality', touch ? /^touch\b/ : /^desktop\b/);

    const other = touch ? 'desktop' : 'touch';
    await page.goto(`${LAB_HERO}&quality=${other}`);
    await waitForStates(page, 'placeholder', ['hero']);
    await expect(slot(page, 'hero')).toHaveAttribute('data-slot-quality', new RegExp(`^${other}\\b`));
    expect(problems).toEqual([]);
  });
});
