/**
 * Živý dvojník (src/three/twin/, src/scripts/twin.ts) a kontrola modelu (scripts/check-twin.mjs).
 * Stránka s modelem běží ze samostatného testovacího buildu s náhradní hlavou:
 *   node scripts/twin-test-build.mjs
 * Headless Chromium kreslí WebGL procesorem, proto `?3d=software`; netestuje se vzhled, ale
 * návaznost na render, pohyb, klid, výpadky a to, že se bez modelu nic navíc nestahuje.
 */
import { test, expect, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkTwin } from '../scripts/check-twin.mjs';
import { serve } from '../scripts/serve-cv-gaze.mjs';
import { TWIN_LIVE, TWIN_RENDER } from '../src/lib/twin';
import { BLINK_GAP_MS, LIMITS, Mind } from '../src/three/twin/behavior';
import { freeScroll } from './scroll';
import type { TwinDebug, TwinHandle } from '../src/three/twin/stage';

const WORK = fileURLToPath(new URL('../.astro/twin-test/', import.meta.url));
const HAS_MODEL = existsSync(fileURLToPath(new URL('../public/models/twin.glb', import.meta.url)));
const isMobile = (name: string) => name === 'android';
type TwinElement = HTMLElement & { twin?: TwinHandle | null };

/* ------------------------------------------------------------------ */
/* Chování bez prohlížeče                                              */
/* ------------------------------------------------------------------ */

test.describe('chování: pohled, mrkání, výraz', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'stačí jednou'));
  const TIMES = { eye: 150, head: 700, face: 500, blink: 300 };
  const calm = { smile: 0, brow: 0 };

  test('oči první, hlava se dotočí v omezeném rozsahu, součet míří na cíl', () => {
    const mind = new Mind(TIMES);
    let now = 0;
    const run = (ms: number, x: number, y: number) => {
      let moving = true;
      for (const end = now + ms; now < end; now += 16) moving = mind.step(now, 16, { x, y }, calm, false);
      return moving;
    };
    run(96, 1, 0);
    expect(mind.pose.eyeYaw, 'oči mají být napřed').toBeGreaterThan(mind.pose.headYaw * 1.5);
    const early = mind.pose.eyeYaw;
    expect(run(2500, 1, 0), 'pohyb nedoběhl').toBe(false);
    expect(mind.pose.headYaw + mind.pose.eyeYaw).toBeCloseTo(LIMITS.gazeYaw, 2);
    expect(mind.pose.headYaw).toBeLessThanOrEqual(LIMITS.headYaw);
    expect(mind.pose.eyeYaw, 'oči se mají vrátit ke středu').toBeLessThan(early);
    run(2500, -9, 9); // cíl mimo rozsah
    expect(mind.pose.headYaw).toBeGreaterThanOrEqual(-LIMITS.headYaw);
    expect(mind.pose.headPitch).toBeLessThanOrEqual(LIMITS.headPitch);
    run(2500, 0, 0);
    for (const v of Object.values(mind.pose)) expect(v).toBe(0);
  });

  test('mrká nepravidelně a jen když smí', () => {
    let seed = 7;
    const mind = new Mind(TIMES, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
    const starts: number[] = [];
    let peak = 0;
    for (let now = 16; now < 60_000; now += 16) {
      const before = mind.blinks;
      mind.step(now, 16, { x: 0, y: 0 }, calm, true);
      if (mind.blinks > before) starts.push(now);
      peak = Math.max(peak, mind.pose.blink);
    }
    const gaps = starts.slice(1).map((t, i) => t - starts[i]);
    expect(peak).toBeGreaterThan(0.95);
    expect(gaps.length).toBeGreaterThan(8);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(BLINK_GAP_MS[1] + TIMES.blink + 40);
    expect(new Set(gaps.map((g) => Math.round(g / 200))).size, 'odstupy jsou pravidelné').toBeGreaterThan(4);
    const count = mind.blinks;
    for (let now = 61_000; now < 80_000; now += 16) mind.step(now, 16, { x: 0, y: 0 }, calm, false);
    expect(mind.blinks - count).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* Kontrola souboru                                                    */
/* ------------------------------------------------------------------ */

interface Gltf {
  nodes: { name?: string; mesh?: number; children?: number[] }[];
  meshes: { name?: string; extras?: { targetNames?: string[] } }[];
  accessors: { count: number }[];
  bufferViews: object[];
  images?: object[];
}
/** Upraví popis scény v GLB (a případně přidá data na konec binární části). */
function edit(file: Buffer, change: (json: Gltf, binLength: number) => void, extra = Buffer.alloc(0)) {
  const length = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, 20 + length)) as Gltf;
  const bin = Buffer.concat([file.subarray(28 + length), extra]);
  change(json, bin.length - extra.length);
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.write('JSON', 16, 'latin1');
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.write('BIN\0', 4, 'latin1');
  return Buffer.concat([head, text, binHead, bin]);
}

test.describe('scripts/check-twin.mjs', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'stačí jednou'));
  const good = () => readFileSync(`${WORK}public/models/twin.glb`);

  test('správný model projde, bez komprese ne', () => {
    expect(checkTwin(good())).toMatchObject({ errors: [], warnings: [] });
    const raw = checkTwin(readFileSync(`${WORK}raw.glb`)).errors;
    expect(raw).toHaveLength(1);
    expect(raw[0]).toContain('Meshopt');
    expect(checkTwin(Buffer.from('nic')).errors).toHaveLength(1);
  });

  test('pozná chybějící kloub, tvar, příliš trojúhelníků, velkou texturu i soubor', () => {
    const errors = (change: (json: Gltf, bin: number) => void, extra?: Buffer<ArrayBuffer>) => checkTwin(edit(good(), change, extra)).errors.join('\n');
    const node = (j: Gltf, name: string) => j.nodes.find((n) => n.name === name)!;
    expect(errors(() => {})).toBe('');
    expect(errors((j) => (node(j, 'eye_L').name = 'oko'))).toContain('Chybí levé oko');
    expect(errors((j) => (node(j, 'head').name = 'x'))).toContain('Chybí hlava');
    expect(errors((j) => (node(j, 'eye_R').mesh = 0))).toContain('přímo povrch');
    expect(errors((j) => (node(j, 'neck_01').children = []))).toContain('Hlava není pod krkem');
    expect(errors((j) => j.meshes.forEach((m) => m.extras?.targetNames && (m.extras.targetNames = m.extras.targetNames.map((n) => n.replace('mouthSmileLeft', 'jiny')))))).toContain('mouthSmileLeft');
    expect(errors((j) => j.accessors.forEach((a) => (a.count *= 20)))).toContain('trojúhelníků');
    expect(errors(() => {}, Buffer.alloc(3 * 1024 * 1024))).toContain('nejvýš smí mít 3.00 MB');

    // hlavička WebP 2048 × 512
    const webp = Buffer.alloc(32);
    webp.write('RIFF', 0, 'latin1');
    webp.write('WEBPVP8X', 8, 'latin1');
    webp.writeUIntLE(2047, 24, 3);
    webp.writeUIntLE(511, 27, 3);
    const withImage = (mimeType: string) =>
      errors((j, bin) => {
        j.bufferViews.push({ buffer: 0, byteOffset: bin, byteLength: webp.length });
        j.images = [{ name: 'kuze', mimeType, bufferView: j.bufferViews.length - 1 }];
      }, webp);
    expect(withImage('image/webp')).toContain('2048 × 512');
    expect(withImage('image/png')).toContain('má být WebP');
    expect(withImage('image/ktx2')).toContain('KTX2');
  });
});

/* ------------------------------------------------------------------ */
/* Stránka s modelem                                                   */
/* ------------------------------------------------------------------ */

let server: Awaited<ReturnType<typeof serve>>;
test.beforeAll(async () => {
  if (!existsSync(`${WORK}dist`)) throw new Error('Chybí testovací build: node scripts/twin-test-build.mjs');
  server = await serve(`${WORK}dist`);
});
test.afterAll(async () => server?.close());

function watch(page: Page) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('[dvojník]')) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return { errors, glb: () => requests.filter((p) => p.endsWith('.glb')), requests };
}

async function open(page: Page, url: string, touch = false) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
  }
  await page.goto(url);
  await page.waitForLoadState('load');
}

/** První stav hned po naběhnutí – ještě v poloze renderu. */
const firstState = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<TwinDebug>((resolve) => {
        const look = () => {
          const twin = document.querySelector<TwinElement>('[data-twin]')?.twin;
          if (twin) resolve(twin.debug());
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
const debug = (page: Page) => page.evaluate(() => document.querySelector<TwinElement>('[data-twin]')!.twin!.debug());
const live = (page: Page) => expect.poll(async () => (await debug(page)).phase, { timeout: 60_000 }).toBe('live');
const twin = (page: Page) => page.locator('[data-twin]');
const render = (page: Page) => page.locator('[data-twin] img');
const scrollTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
/** Počká, až se nic nehýbe a ani už nemá naplánované mrknutí. */
async function still(page: Page) {
  await page.waitForTimeout(5500);
  await expect.poll(async () => (await debug(page)).running, { timeout: 20_000 }).toBe(false);
}

test.describe('úvod s modelem (testovací build)', () => {
  test.describe.configure({ timeout: 150_000 });

  test('naváže na render bez skoku, odjede na hlavu s rameny a utichne', async ({ page }) => {
    const { errors, glb, requests } = watch(page);
    await open(page, `${server.url}?3d=software`);
    const first = await firstState(page);
    expect(first.phase).toBe('poster');
    expect(first.eye.x).toBeCloseTo(TWIN_RENDER.frame.eyeX, 2);
    expect(first.eye.y).toBeCloseTo(TWIN_RENDER.frame.eyeY, 2);
    expect(first.eyeToTop).toBeCloseTo(TWIN_RENDER.frame.eyeToTop, 1);
    expect(first.pose.headYaw).toBeCloseTo(TWIN_RENDER.frame.yaw, 3);
    expect(first.missing).toEqual([]);
    expect(first.triangles).toBeGreaterThan(1000);

    await expect(twin(page)).toHaveAttribute('data-twin-state', 'ready');
    await expect(page.locator('.twin-canvas')).toHaveCSS('opacity', '1');
    await expect(render(page)).toHaveCSS('opacity', '0');
    // canvas má uprostřed přesně čtverec s renderem
    const box = await page.evaluate(() => {
      const c = document.querySelector('.twin-canvas')!.getBoundingClientRect();
      const i = document.querySelector('[data-twin] img')!.getBoundingClientRect();
      return { dx: c.left + c.width / 2 - i.left - i.width / 2, dy: c.top - i.top, h: c.height - i.height, aspect: c.width / c.height, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    expect(Math.abs(box.dx)).toBeLessThan(1);
    expect(Math.abs(box.dy)).toBeLessThan(1);
    expect(Math.abs(box.h)).toBeLessThan(1);
    expect(box.aspect).toBeCloseTo(1.4, 2);
    expect(box.overflowX, 'vodorovný posuvník').toBeLessThanOrEqual(0);

    await live(page);
    await still(page);
    const rest = await debug(page);
    expect(rest.eye.x).toBeCloseTo(TWIN_LIVE.eyeX, 2);
    expect(rest.eye.y).toBeCloseTo(TWIN_LIVE.eyeY, 2);
    expect(Math.abs(rest.pose.headYaw) + Math.abs(rest.pose.eyeYaw)).toBeLessThan(0.01);
    expect(rest.blinks, 'ani jednou nemrkl').toBeGreaterThan(0);
    // do 5 s je klid (WCAG 2.2.2) a nic se nekreslí
    await page.waitForTimeout(2000);
    expect((await debug(page)).frames).toBe(rest.frames);

    expect(glb()).toHaveLength(1);
    expect(requests.indexOf(glb()[0]), 'model se stahuje až po renderu').toBeGreaterThan(requests.findIndex((p) => p.endsWith('twin-render.webp')));
    expect(requests.filter((p) => /proxy/.test(p)), 'náhradní hlava nepatří na úvodní stránku').toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('počítač: oči napřed, hlava za nimi, po klidu zpět; u výzvy obočí a úsměv', async ({ page }, info) => {
    test.skip(isMobile(info.project.name), 'jen desktop');
    await open(page, `${server.url}?3d=software`);
    await firstState(page);
    await live(page);
    await still(page);
    const { width, height } = page.viewportSize()!;
    // záznam průběhu: poměr očí a hlavy hned po pohybu
    await page.evaluate(() => {
      const t = document.querySelector<TwinElement>('[data-twin]')!.twin!;
      const log: { eye: number; head: number }[] = [];
      (window as unknown as { __log: typeof log }).__log = log;
      const loop = () => {
        const { eyeYaw, headYaw } = t.debug().pose;
        log.push({ eye: eyeYaw, head: headYaw });
        requestAnimationFrame(loop);
      };
      loop();
    });
    const at = async (x: number, y: number) => {
      // kurzor se pořád trochu hýbe, aby se pohled nevrátil na návštěvníka
      for (let i = 0; i < 14; i++) {
        await page.mouse.move(x + (i % 2), y);
        await page.waitForTimeout(110);
      }
      return (await debug(page)).pose;
    };
    const left = await at(4, height / 2);
    expect(left.headYaw, 'hlava vlevo').toBeLessThan(-0.2);
    expect(left.headYaw).toBeGreaterThanOrEqual(-LIMITS.headYaw);
    expect(left.headYaw + left.eyeYaw).toBeLessThan(-0.5);
    const log = await page.evaluate(() => (window as unknown as { __log: { eye: number; head: number }[] }).__log);
    const started = log.find((s) => Math.abs(s.eye) > 0.05)!;
    expect(Math.abs(started.eye), 'oči mají být napřed').toBeGreaterThan(Math.abs(started.head));
    const right = await at(width - 4, height / 2);
    expect(right.headYaw).toBeGreaterThan(0.1);
    const down = await at(width / 2, height - 4);
    expect(down.headPitch).toBeGreaterThan(0.05);

    // u výzvy v liště zvedne obočí, na ní se usměje
    const cta = (await page.locator('.site-header [data-twin-smile]').boundingBox())!;
    const near = await at(cta.x + cta.width / 2, cta.y + cta.height + 60);
    expect(near.brow, 'obočí u výzvy').toBeGreaterThan(0.1);
    expect(near.smile).toBeLessThan(0.02);
    const over = await at(cta.x + cta.width / 2, cta.y + cta.height / 2);
    expect(over.smile, 'úsměv na výzvě').toBeGreaterThan(0.3);

    await page.mouse.move(width / 2, height / 2);
    await expect
      .poll(async () => {
        const p = (await debug(page)).pose;
        return Math.abs(p.headYaw) + Math.abs(p.eyeYaw) + Math.abs(p.headPitch) + p.smile;
      }, { timeout: 15_000, message: 'po klidu zpět na návštěvníka' })
      .toBeLessThan(0.02);
  });

  test('telefon: za prstem, při posunu dolů se dívá na obsah a stránka jede normálně', async ({ page }, info) => {
    test.skip(!isMobile(info.project.name), 'jen telefon');
    const { errors } = watch(page);
    await freeScroll(page); // stojí se uprostřed úvodu
    await open(page, `${server.url}?3d=software`, true);
    await firstState(page);
    await live(page);
    const cdp = await page.context().newCDPSession(page);
    const point = (x: number, y: number) => [{ x, y, id: 1 }];
    const { width } = page.viewportSize()!;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(width - 6, 300) });
    await expect.poll(async () => (await debug(page)).pose.headYaw, { timeout: 15_000 }).toBeGreaterThan(0.15);
    // tah nahoru posune stránku, nic ho nebrzdí
    for (let y = 300; y >= 60; y -= 20) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(width - 6, y) });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(80);

    await scrollTo(page, Math.round(page.viewportSize()!.height * 0.45));
    await expect.poll(async () => (await debug(page)).pose.headPitch, { timeout: 15_000, message: 'pohled dolů na obsah' }).toBeGreaterThan(0.05);
    await scrollTo(page, 0);
    await expect
      .poll(async () => {
        const p = (await debug(page)).pose;
        return Math.abs(p.headPitch) + Math.abs(p.headYaw);
      }, { timeout: 15_000, message: 'nahoře zpět na návštěvníka' })
      .toBeLessThan(0.02);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('mimo obraz a na skryté kartě se nic nepočítá', async ({ page }) => {
    await open(page, `${server.url}?3d=software`);
    await firstState(page);
    await live(page);
    await scrollTo(page, 3000);
    await page.waitForTimeout(600);
    const away = await debug(page);
    expect(away.running).toBe(false);
    await page.mouse.move(50, 200);
    await page.mouse.move(300, 400);
    await page.waitForTimeout(800);
    expect((await debug(page)).frames, 'mimo obraz se kreslí').toBe(away.frames);

    await scrollTo(page, 0);
    await expect.poll(async () => (await debug(page)).frames).toBeGreaterThan(away.frames);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hidden = await debug(page);
    expect(hidden.running).toBe(false);
    await page.mouse.move(600, 300);
    await page.waitForTimeout(800);
    expect((await debug(page)).frames, 'na skryté kartě se kreslí').toBe(hidden.frames);
  });

  test('omezený pohyb: statický render, model se nestahuje; zapnutí za běhu vrátí render hned', async ({ page }) => {
    const { errors, glb } = watch(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, `${server.url}?3d=software`);
    await page.waitForTimeout(3000);
    expect(glb()).toEqual([]);
    await expect(render(page)).toHaveCSS('opacity', '1');
    await expect(page.locator('.twin-canvas')).toHaveCount(0);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'ready', { timeout: 60_000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'static');
    await expect(page.locator('.twin-canvas')).toHaveCount(0);
    await expect(render(page)).toHaveCSS('opacity', '1');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('ztráta WebGL vrátí render; bez grafické karty se model nestahuje', async ({ page }) => {
    const { glb } = watch(page);
    await open(page, server.url);
    await page.waitForTimeout(3000);
    if (!(await page.evaluate(() => document.documentElement.classList.contains('will-3d')))) expect(glb()).toEqual([]);

    await open(page, `${server.url}?3d=software`);
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'ready', { timeout: 60_000 });
    await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('.twin-canvas')!;
      c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
    });
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'static');
    await expect(page.locator('.twin-canvas')).toHaveCount(0);
    await expect(render(page)).toHaveCSS('opacity', '1');
  });
});

/* ------------------------------------------------------------------ */
/* Web bez modelu a zkušební stránka                                   */
/* ------------------------------------------------------------------ */

test('úvod bez twin.glb: jen render, žádný skript ani dotaz navíc', async ({ page }) => {
  test.skip(HAS_MODEL, 'model už v repozitáři je');
  const { errors, requests } = watch(page);
  await page.goto('?3d=software');
  await page.waitForLoadState('load');
  await page.waitForTimeout(3000);
  await expect(page.locator('[data-twin-model]')).toHaveCount(0);
  await expect(page.locator('.twin-canvas')).toHaveCount(0);
  expect(requests.filter((p) => /twin\.glb|\/(twin|stage|proxy)[.\w-]*\.js/i.test(p))).toEqual([]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test.describe('zkušební stránka /lab/twin/', () => {
  test.describe.configure({ timeout: 120_000 });

  test('náhradní hlava, výrazy, překryv a snímek pro úvod', async ({ page }) => {
    const { errors } = watch(page);
    await open(page, 'lab/twin/?3d=software');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await firstState(page);
    await live(page);
    await expect(page.locator('[data-lab-note]')).toContainText('Všechny klouby a tvary jsou na místě');

    await page.locator('[data-do="smile"]').click();
    await expect.poll(async () => (await debug(page)).pose.smile, { timeout: 15_000 }).toBeGreaterThan(0.2);
    const blinks = (await debug(page)).blinks;
    await page.locator('[data-do="blink"]').click();
    await expect.poll(async () => (await debug(page)).blinks, { timeout: 15_000 }).toBeGreaterThan(blinks);

    await page.locator('[data-hold]').check();
    const held = await debug(page);
    expect(held.eye.x).toBeCloseTo(TWIN_RENDER.frame.eyeX, 2);
    expect(held.eye.y).toBeCloseTo(TWIN_RENDER.frame.eyeY, 2);
    await expect(render(page)).toHaveCSS('opacity', '1');
    await page.locator('[data-hold]').uncheck();

    const saved = page.waitForEvent('download');
    await page.locator('[data-do="snapshot"]').click();
    const file = readFileSync(await (await saved).path());
    expect(file.toString('latin1', 8, 12)).toBe('WEBP');
    expect(file.length).toBeGreaterThan(3000);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('model vybraný z počítače se načte bez odeslání, vadný soubor nechá render', async ({ page }) => {
    await open(page, 'lab/twin/?3d=software');
    await firstState(page);
    const sent: string[] = [];
    page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()));
    await page.locator('[data-lab-file]').setInputFiles(`${WORK}public/models/twin.glb`);
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'ready', { timeout: 60_000 });
    await expect(page.locator('[data-lab-note]')).toContainText('Všechny klouby a tvary jsou na místě');
    await expect(page.locator('.twin-canvas')).toHaveCount(1);
    await live(page);

    await page.locator('[data-lab-file]').setInputFiles({ name: 'vadny.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from('nic') });
    await expect(page.locator('[data-lab-note]')).toContainText('Model se nepodařilo spustit');
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'static');
    await expect(page.locator('.twin-canvas')).toHaveCount(0);
    await expect(render(page)).toHaveCSS('opacity', '1');
    expect(sent).toEqual([]);
  });

  test('chybějící klouby a tvary nic neshodí', async ({ page }) => {
    // náhradní hlavě se po cestě přejmenují oči, krk i tvary – zůstane jen hlava
    await page.route(/\/proxy[^/]*\.js$/, async (route) => {
      const res = await route.fetch();
      const body = (await res.text())
        .replaceAll('eye_', 'oko_')
        .replaceAll('neck_01', 'x')
        .replaceAll('mouthSmile', 'a')
        .replaceAll('eyeBlink', 'b')
        .replaceAll('browOuterUp', 'c')
        .replaceAll('browInnerUp', 'd');
      await route.fulfill({ response: res, body });
    });
    const { errors } = watch(page);
    await open(page, 'lab/twin/?3d=software');
    const first = await firstState(page);
    expect(first.missing).toEqual(expect.arrayContaining(['neck', 'eyeLeft', 'eyeRight', 'eyeBlinkLeft', 'browInnerUp', 'mouthSmileLeft']));
    await live(page);
    await page.locator('[data-do="smile"]').click();
    await page.locator('[data-do="blink"]').click();
    await page.waitForTimeout(1500);
    await expect(twin(page)).toHaveAttribute('data-twin-state', 'ready');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
