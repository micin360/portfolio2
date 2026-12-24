/**
 * Testy chování stránky v prohlížeči (telefon s Androidem + desktop):
 *   1. konzole bez chyb (běžně, bez WebGL, s prefers-reduced-motion), chybějící .glb
 *   2. sekce úvodní stránky ve správném pořadí, texty bez JS a bez animací
 *   3. pevná lišta nezávisí na safe-area insetu
 *   4. posun rozvržení při načtení (CLS 0) a rozvržení nečeká na skripty
 *   5. zvýraznění, které po klepnutí „visí“; hover myší a fokus z klávesnice
 *   6. přepnutí jazyka na místě (bez načtení stránky)
 *   7. lišta, video „až po kliknutí“; zvětšení karty videa, vstupní animace,
 *      obrázky, plánování 3D míst a ?3d=off
 *   8. detail projektu a návrat, výpis projektů, interní odkazy
 * Vzhled úvodní stránky (barvy prací, výřezy, nadpisy, šířky) je v tests/home.spec.ts,
 * vnitřních stránek v tests/pages.spec.ts,
 * 3D scény mají vlastní testy v tests/three.spec.ts.
 *
 * Nový ovladač = nový řádek v CONTROLS níže. Nová sekce = src/lib/nav.ts + SECTIONS níže.
 */
import { test, expect, type Page, type CDPSession, type ConsoleMessage } from '@playwright/test';

const BASE = '/portfolio2/';

/* ------------------------------------------------------------------ */
/* Ovladače (jediné místo, kde se přidávají)                           */
/* ------------------------------------------------------------------ */

interface Control {
  name: string;
  /** stránka relativně k /portfolio2/ */
  path: string;
  /** prvek, na který se klepe / najíždí myší (první shoda) */
  target: string;
  /** stavová vrstva: selektor UVNITŘ cíle (null = cíl sám) a pseudo-element */
  layer: { within: string | null; pseudo: '::before' | '::after' };
  /** co dostane fokus z klávesnice (uvnitř cíle; null = cíl sám) */
  focus?: string | null;
  /** kde je vidět obrys fokusu (uvnitř cíle; null = cíl sám) a případně na pseudo-elementu */
  ring?: { within: string | null; pseudo?: '::before' | '::after' };
  /** jen na desktopu (na telefonu je prvek schovaný) */
  desktopOnly?: boolean;
}

const CONTROLS: Control[] = [
  { name: 'přepínač jazyka', path: '', target: '[data-lang-switch]', layer: { within: null, pseudo: '::before' } },
  { name: 'jméno v liště', path: '', target: '.brand', layer: { within: null, pseudo: '::before' }, desktopOnly: true },
  { name: 'odkaz v liště', path: '', target: '.site-header .nav-link', layer: { within: null, pseudo: '::before' } },
  { name: 'tlačítko (obrysové)', path: '', target: '.works-all .btn--ghost', layer: { within: null, pseudo: '::before' } },
  { name: 'tlačítko (plné)', path: '', target: '#kontakt .btn--primary', layer: { within: null, pseudo: '::before' } },
  {
    name: 'práce na úvodní stránce',
    path: '',
    target: '.work .how',
    layer: { within: '.how-btn', pseudo: '::before' },
    ring: { within: '.how-btn' },
  },
  {
    name: 'karta projektu (výpis)',
    path: 'projects/',
    target: '[data-project-list] .project-card',
    layer: { within: null, pseudo: '::after' },
    focus: '.title a:visible',
    ring: { within: '.title a:visible', pseudo: '::before' },
  },
  { name: 'pozastavení slov v úvodu', path: '', target: '[data-focus-toggle]', layer: { within: null, pseudo: '::before' } },
  { name: 'odkaz na práce v úvodu', path: '', target: '.hero-work', layer: { within: null, pseudo: '::before' } },
  {
    name: 'karta projektu (Lab)',
    path: 'lab/',
    target: '[data-lab-list="studies"] .project-card',
    layer: { within: null, pseudo: '::after' },
    focus: '.title a:visible',
    ring: { within: '.title a:visible', pseudo: '::before' },
  },
  {
    name: 'textová karta (Lab)',
    path: 'lab/',
    target: '[data-lab-list="tools"] .project-card',
    layer: { within: null, pseudo: '::after' },
    focus: '.title a:visible',
    ring: { within: '.title a:visible', pseudo: '::before' },
  },
  { name: 'přepínač skupin prací', path: 'projects/', target: '[data-work-switch] a[data-group="hry"]', layer: { within: null, pseudo: '::before' } },
  { name: 'odkaz pod hrami', path: 'projects/', target: '[data-pipeline] .btn', layer: { within: null, pseudo: '::before' } },
  { name: 'odkaz na Lab', path: 'projects/', target: '[data-lab-link]', layer: { within: null, pseudo: '::before' } },
  { name: 'Technický postup', path: 'projects/pcg-foliage/', target: '.tech summary', layer: { within: null, pseudo: '::before' } },
  { name: 'tlačítko zkušebny dvojníka', path: 'lab/twin/', target: '[data-do="smile"]', layer: { within: null, pseudo: '::before' } },
  { name: 'odkaz na EZDraft v úvodu', path: '', target: '#agenti .btn', layer: { within: null, pseudo: '::before' } },
  { name: 'odkaz na GitHub (EZDraft)', path: 'ezdraft/', target: '[data-repo]', layer: { within: null, pseudo: '::before' } },
  { name: 'další projekt', path: 'projects/pcg-foliage/', target: '.next-card', layer: { within: null, pseudo: '::before' } },
];

/** Sekce úvodní stránky v pořadí (stejně jako src/lib/nav.ts). */
const SECTIONS = ['uvod', 'ukazka', 'prace', 'agenti', 'dovednosti', 'profil', 'kontakt'];
/** Místa pro 3D model na úvodní stránce (v pořadí) a sekce, ve kterých jsou. */
const SLOTS = { feature: 'dovednosti', hero: 'kontakt' } as const;

const DETAIL = 'projects/pcg-foliage/';
const PAGES = ['', 'projects/', 'lab/', 'ezdraft/', DETAIL];
const LANGS = ['', 'en/'];

/** Hlavní věta úvodu, jak ji dostanou čtečky (viditelná slova se střídají: tests/focus.spec.ts). */
const EN_FOCUS = 'I make product renders, game characters, ad animations, game worlds and brand graphics.';
const CS_FOCUS = 'Dělám produktové rendery, postavy do her, reklamní animace, herní světy a grafiku pro značky.';

/* ------------------------------------------------------------------ */
/* Pomocné funkce                                                      */
/* ------------------------------------------------------------------ */

const isMobile = (name: string) => name === 'android';

/** YouTube se v testech nenačítá (žádné vnější dotazy). */
async function blockExternal(page: Page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }),
  );
}

/** Sbírá chyby z konzole a nezachycené výjimky. */
function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    // zrušené dotazy (odchod ze stránky, líné obrázky) nejsou chyba
    if (r.url().startsWith('http://127.0.0.1') && r.failure()?.errorText !== 'net::ERR_ABORTED') {
      errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`);
    }
  });
  page.on('response', (r) => {
    if (r.url().startsWith('http://127.0.0.1') && r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return errors;
}

/** Prohlížeč bez WebGL: getContext('webgl'|'webgl2') vrací null. */
async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as any;
    const orig = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null;
      return orig.call(this, type, ...rest);
    };
  });
}

/** Projede stránku až dolů a zpět (spustí líné načítání, odhalení, 3D místa). */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.8);
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(600);
}

/** Telefon: média jako na skutečném dotykovém zařízení (hover: none, pointer: coarse). */
async function touchMedia(cdp: CDPSession) {
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'hover', value: 'none' },
      { name: 'any-hover', value: 'none' },
      { name: 'pointer', value: 'coarse' },
      { name: 'any-pointer', value: 'coarse' },
    ],
  });
}

/** Průhlednost stavové vrstvy ovladače (vypočtený styl pseudo-elementu). */
async function layerOpacity(page: Page, c: Control): Promise<number> {
  const value = await page.evaluate(
    ({ target, within, pseudo }) => {
      const t = document.querySelector(target);
      const el = within ? t?.querySelector(within) : t;
      if (!el) return 'missing';
      return getComputedStyle(el, pseudo).opacity;
    },
    { target: c.target, within: c.layer.within, pseudo: c.layer.pseudo },
  );
  expect(value, `${c.name}: prvek se stavovou vrstvou nenalezen`).not.toBe('missing');
  return Number(value);
}

/** Počká, až doběhnou CSS přechody (max. 3 s; nekonečné animace se nečekají). */
async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => {
            const t = a.effect?.getComputedTiming();
            return t && t.iterations !== Infinity && !(a.timeline && !(a.timeline instanceof DocumentTimeline));
          })
          .map((a) => a.finished.catch(() => {})),
      ),
      new Promise((r) => setTimeout(r, 3000)),
    ]),
  );
  await page.waitForTimeout(50);
}

/** Klepnutí bez odchodu ze stránky (odkazy by jinak navigovaly). */
async function stayOnPage(page: Page) {
  await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault(), true));
}

/** Klepnutí/kliknutí na místě, kde prvek právě je – bez posunu stránky. */
async function pressInPlace(page: Page, selector: string, mobile: boolean) {
  const box = (await page.locator(selector).first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (mobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function fixedBoxes(page: Page) {
  return page.evaluate(() => {
    const r = (el: Element | null) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
    };
    return {
      header: r(document.querySelector('.site-header')),
      brand: r(document.querySelector('.brand')),
      lang: r(document.querySelector('[data-lang-switch]')),
      links: [...document.querySelectorAll('.nav-link')].map(r),
      hero: r(document.querySelector('.hero')),
    };
  });
}

/* ------------------------------------------------------------------ */
/* 1. Konzole bez chyb                                                 */
/* ------------------------------------------------------------------ */

test.describe('konzole bez chyb', () => {
  const variants = [
    { name: 'běžně', webgl: true, reduced: false },
    { name: 'bez WebGL', webgl: false, reduced: false },
    { name: 's prefers-reduced-motion', webgl: true, reduced: true },
  ];
  for (const v of variants) {
    for (const lang of LANGS) {
      for (const p of PAGES) {
        test(`/${lang}${p} – ${v.name}`, async ({ page }) => {
          await blockExternal(page);
          const errors = collectErrors(page);
          if (!v.webgl) await disableWebGL(page);
          if (v.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.goto(lang + p);
          await page.waitForLoadState('load');
          await scrollThrough(page);
          expect(errors, errors.join('\n')).toEqual([]);
        });
      }
    }
  }

  test('bez WebGL zůstane statický fallback 3D míst', async ({ page }) => {
    await disableWebGL(page);
    await page.goto('');
    await page.waitForLoadState('load');
    await scrollThrough(page);
    for (const slot of Object.keys(SLOTS)) {
      const el = page.locator(`[data-model-slot="${slot}"]`);
      await expect(el.locator('.model-fallback')).toBeVisible();
      // žádný viditelný canvas
      const visibleCanvas = await el.evaluate((n) =>
        [...n.querySelectorAll('canvas')].some((c) => Number(getComputedStyle(c).opacity) > 0),
      );
      expect(visibleCanvas, `${slot}: bez WebGL je vidět canvas`).toBe(false);
    }
  });

  test('chybějící .glb: žádný dotaz na model, zástupný objekt bez chyby', async ({ page }) => {
    const errors = collectErrors(page);
    const glb: string[] = [];
    page.on('request', (r) => {
      if (/\.glb(\?|$)/.test(r.url())) glb.push(r.url());
    });
    await page.goto('');
    await page.waitForLoadState('load');
    await scrollThrough(page);
    const slots = await page.locator('[data-model-slot]').evaluateAll((els) =>
      els.map((e) => ({ slot: (e as HTMLElement).dataset.modelSlot, url: (e as HTMLElement).dataset.modelUrl ?? null })),
    );
    expect(slots.map((s) => s.slot)).toEqual(Object.keys(SLOTS));
    // adresa modelu se předá jen pro soubory, které při buildu existovaly – a ty musí jít stáhnout
    for (const s of slots) {
      if (!s.url) continue;
      expect(s.url).toBe(`${BASE}models/${s.slot}.glb`);
      const res = await page.request.get(s.url);
      expect(res.ok(), `${s.url} existuje při buildu, ale nejde stáhnout`).toBe(true);
    }
    const missing = slots.filter((s) => !s.url).map((s) => `${BASE}models/${s.slot}.glb`);
    expect(glb.filter((u) => missing.some((m) => u.endsWith(m))), 'dotaz na chybějící model').toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* 2. Sekce a texty                                                    */
/* ------------------------------------------------------------------ */

test.describe('sekce úvodní stránky', () => {
  test('všechny sekce existují ve správném pořadí, 3D místa jsou ve svých sekcích', async ({ page }) => {
    await page.goto('');
    const ids = await page.locator('main > section').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(SECTIONS);
    for (const [slot, section] of Object.entries(SLOTS)) {
      await expect(page.locator(`#${section} [data-model-slot="${slot}"]`)).toHaveCount(1);
    }
    // každá sekce má přístupný název
    for (const id of SECTIONS) {
      const labelled = await page.locator(`#${id}`).getAttribute('aria-labelledby');
      expect(labelled, `#${id} bez aria-labelledby`).toBeTruthy();
      await expect(page.locator(`[id="${labelled}"]`).first()).toBeAttached();
    }
    // jméno a „Dělám …“, video, práce, co dělám, příběh, kontakt, patička
    await expect(page.locator('#uvod h1')).toHaveText(/Martin\s*Luskač/);
    await expect(page.locator('[data-focus-text]')).toHaveText(CS_FOCUS, { useInnerText: true });
    await expect(page.locator('#ukazka .video-poster')).toHaveCount(1);
    await expect(page.locator('#prace .work')).toHaveCount(9);
    await expect(page.locator('#prace a[href="/portfolio2/projects/"]').first()).toBeAttached();
    await expect(page.locator('#dovednosti .service')).toHaveCount(4);
    await expect(page.locator('#profil h2')).toHaveText('Řídím vlaky. A stavím světy.', { useInnerText: true });
    await expect(page.locator('#kontakt a[href^="mailto:"]').first()).toBeVisible();
    await expect(page.locator('footer#paticka')).toHaveCount(1);
  });

  test('výchozí jazyk je čeština', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
  });

  test('s prefers-reduced-motion je všechno vidět hned (nic se neskrývá)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.classList.contains('motion'))).toBe(false);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('[data-reveal]')]
        .filter((e) => e.getClientRects().length && Number(getComputedStyle(e).opacity) < 1)
        .map((e) => e.className),
    );
    expect(hidden).toEqual([]);
  });

  test('odhalení: obsah pod ohybem se po doscrollování ukáže', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(1500);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('[data-reveal]')]
        .filter((e) => e.getClientRects().length && !e.classList.contains('is-in'))
        .map((e) => e.className),
    );
    expect(hidden, 'po projetí stránky zůstalo něco skryté').toEqual([]);
  });
});

test.describe('bez JavaScriptu', () => {
  test.use({ javaScriptEnabled: false });

  test('texty jsou vidět, 3D místa ukazují fallback, lišta vede na sekce', async ({ page }) => {
    await page.goto('');
    // nástup úvodu je čistě CSS animace (s JS i bez něj) – nechat doběhnout
    await page.waitForTimeout(1600);
    await expect(page.locator('#uvod .focus-word').first()).toBeVisible();
    await expect(page.locator('#prace .work .how').first()).toBeVisible();
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll('[data-reveal], h1, h2, p')]
        .filter((e) => e.getClientRects().length && Number(getComputedStyle(e).opacity) < 1)
        .map((e) => e.tagName + '.' + e.className),
    );
    expect(hidden).toEqual([]);
    for (const slot of Object.keys(SLOTS)) {
      await expect(page.locator(`[data-model-slot="${slot}"] .model-fallback`)).toBeVisible();
    }
    await page.locator('.site-header a[href="#profil"]').click();
    await expect(page).toHaveURL(/#profil$/);
    await expect(page.locator('#profil h2')).toBeInViewport();
    await expect(page.locator('.site-header')).toBeInViewport();
    // video bez JS = odkaz na YouTube
    await expect(page.locator('#ukazka .video-poster')).toHaveAttribute('href', /^https:\/\/(www\.)?youtu/);
  });

  test('přepínač jazyka je odkaz na druhou jazykovou adresu', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('href', `${BASE}en/`);
    await page.locator('[data-lang-switch]').click();
    await page.waitForURL(`**${BASE}en/`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-focus-text]')).toHaveText(EN_FOCUS, { useInnerText: true });
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('href', BASE);
  });

  test('detail projektu: odkaz na druhou jazykovou verzi', async ({ page }) => {
    await page.goto(DETAIL);
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('href', `${BASE}en/${DETAIL}`);
  });
});

/* ------------------------------------------------------------------ */
/* 3. Pevná lišta a safe-area inset (telefon)                          */
/* ------------------------------------------------------------------ */

test.describe('lišta nezávisí na safe-area insetu', () => {
  test.beforeEach(({}, info) => test.skip(!isMobile(info.project.name), 'jen telefon'));

  for (const lang of LANGS) {
    for (const p of PAGES) {
      test(`/${lang}${p}`, async ({ page }) => {
        await page.goto(lang + p);
        const cdp = await page.context().newCDPSession(page);
        const before = await fixedBoxes(page);
        expect(before.header, 'lišta chybí').not.toBeNull();
        // dotykové plochy v liště aspoň 48 px vysoké, jazyk i široký
        expect(before.lang![2]).toBeGreaterThanOrEqual(48);
        expect(before.links).toHaveLength(4);
        for (const b of [before.lang, ...before.links]) expect(b![3]).toBeGreaterThanOrEqual(48);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', {
          insets: { top: 24, bottom: 34, left: 0, right: 16 },
        });
        await page.waitForTimeout(150);
        const withInset = await fixedBoxes(page);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
        expect(withInset, 'lišta se změnila s nenulovým safe-area insetem').toEqual(before);
      });
    }
  }
});

/* ------------------------------------------------------------------ */
/* 4. Posun rozvržení                                                  */
/* ------------------------------------------------------------------ */

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as any).__shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as any[]) {
        (window as any).__shifts.push({
          value: e.value,
          sources: (e.sources ?? []).map((s: any) => (s.node?.className || s.node?.nodeName || '?') + ''),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

test.describe('posun rozvržení při načtení (CLS 0)', () => {
  test.beforeEach(({}, info) => test.skip(!isMobile(info.project.name), 'jen telefon'));

  const cases = [
    ...LANGS.flatMap((lang) => PAGES.map((p) => ({ name: `/${lang}${p}`, path: lang + p, saved: null as string | null }))),
    // uložená angličtina na české adrese: jazyk přepne inline skript ještě před vykreslením
    { name: '/ s uloženou angličtinou', path: '', saved: 'en' },
    { name: `/${DETAIL} s uloženou angličtinou`, path: DETAIL, saved: 'en' },
  ];

  for (const c of cases) {
    test(c.name, async ({ page }) => {
      await watchShifts(page);
      if (c.saved) await page.addInitScript((l) => localStorage.setItem('lang', l), c.saved);
      const cdp = await page.context().newCDPSession(page);
      // Headless Chrome bez obrazovky vynechává snímky; screencast vynutí každý snímek.
      cdp.on('Page.screencastFrame', (f) => {
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      });
      await cdp.send('Page.enable');
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 10, maxWidth: 200, maxHeight: 400, everyNthFrame: 1 });
      await page.goto(c.path);
      await page.waitForLoadState('load');
      // zpomalení až po prvním načtení (písmo a skripty jsou pak v mezipaměti jako u návštěvníka)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000,
      });
      await page.reload();
      await page.waitForLoadState('load');
      await page.waitForTimeout(2500);
      const shifts = await page.evaluate(() => (window as any).__shifts as { value: number; sources: string[] }[]);
      const sum = shifts.reduce((s, e) => s + e.value, 0);
      expect(sum, `posun rozvržení: ${JSON.stringify(shifts)}`).toBe(0);
    });
  }
});

/**
 * Na pomalém telefonu se stránka vykreslí dřív, než doběhnou modulové skripty.
 * Rozvržení bez nich (jen s inline skriptem v <head>) musí být stejné jako po
 * jejich doběhnutí – jinak se prvek „objeví až skriptem“ a stránka poskočí.
 * Vynechává se obsah 3D míst (canvas vkládá skript, absolutně) a křivka.
 */
const LAYOUT_PROBE = () => {
  // transformace (vstupní animace, zvětšení karty videa) rozvržení nemění a do CLS
  // se nepočítají – měří se rozvržení bez nich
  const neutral = document.createElement('style');
  neutral.textContent =
    '*,*::before,*::after{transform:none!important;scale:none!important;translate:none!important;rotate:none!important;transition:none!important}';
  document.head.append(neutral);
  const skip = (el: Element) =>
    el.closest('[data-model-slot] > :not(.model-fallback), [data-model-slot] canvas, [data-probe-skip], svg, iframe, script, style, template, dialog');
  const out = [...document.querySelectorAll('body *')]
    .filter((el) => !skip(el))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const name =
        el.tagName.toLowerCase() +
        (el.id ? '#' + el.id : '') +
        (typeof el.className === 'string' ? el.className : '')
          .split(/\s+/)
          .filter((c) => c && !c.startsWith('astro-') && !['is-in', 'is-near', 'is-loaded'].includes(c))
          .slice(0, 2)
          .map((c) => '.' + c)
          .join('');
      return `${name} ${Math.round(r.x + scrollX)},${Math.round(r.y + scrollY)} ${Math.round(r.width)}×${Math.round(r.height)}`;
    });
  neutral.remove();
  return out;
};

test.describe('rozvržení nečeká na skripty', () => {
  test.beforeEach(({}, info) => test.skip(!isMobile(info.project.name), 'jen telefon'));

  const cases = [
    ...LANGS.flatMap((lang) => PAGES.map((p) => ({ name: `/${lang}${p}`, path: lang + p, saved: null as string | null }))),
    { name: '/ s uloženou angličtinou', path: '', saved: 'en' },
  ];

  for (const c of cases) {
    test(c.name, async ({ page }) => {
      if (c.saved) await page.addInitScript((l) => localStorage.setItem('lang', l), c.saved);
      await page.goto(c.path);
      await page.waitForLoadState('load');
      await page.waitForTimeout(400);
      const full = await page.evaluate(LAYOUT_PROBE);

      // stejná stránka bez modulových skriptů = první snímek na pomalém zařízení
      await page.route('**/*', async (route) => {
        if (route.request().resourceType() !== 'document') return route.continue();
        const res = await route.fetch();
        const html = (await res.text()).replace(/<script type="module"[\s\S]*?<\/script>/g, '');
        await route.fulfill({ response: res, body: html });
      });
      await page.goto('about:blank');
      await page.goto(c.path);
      await page.waitForLoadState('load');
      await page.waitForTimeout(400);
      const firstPaint = await page.evaluate(LAYOUT_PROBE);
      await page.unroute('**/*');

      const diff: string[] = [];
      for (let i = 0; i < Math.max(full.length, firstPaint.length) && diff.length < 8; i++) {
        if (full[i] !== firstPaint[i]) diff.push(`před skripty: ${firstPaint[i]}  →  po: ${full[i]}`);
      }
      expect(diff, 'rozvržení se po doběhnutí skriptů změní (prvek se ukáže/změní až skriptem)').toEqual([]);
    });
  }
});

/* ------------------------------------------------------------------ */
/* 5. Stavy ovladačů                                                   */
/* ------------------------------------------------------------------ */

test.describe('po klepnutí nezůstane zvýraznění (telefon)', () => {
  test.beforeEach(({}, info) => test.skip(!isMobile(info.project.name), 'jen telefon'));

  for (const c of CONTROLS.filter((x) => !x.desktopOnly)) {
    test(c.name, async ({ page }) => {
      const cdp = await page.context().newCDPSession(page);
      await touchMedia(cdp);
      await page.goto(c.path);
      await stayOnPage(page);
      await page.locator(c.target).first().tap();
      await page.waitForTimeout(250);
      await settle(page);
      expect(await layerOpacity(page, c), `${c.name}: po klepnutí zůstala stavová vrstva`).toBe(0);
    });
  }
});

test.describe('myš a klávesnice (desktop)', () => {
  test.beforeEach(({}, info) => test.skip(isMobile(info.project.name), 'jen desktop'));

  for (const c of CONTROLS) {
    test(`${c.name} – hover myší`, async ({ page }) => {
      await page.goto(c.path);
      const target = page.locator(c.target).first();
      await target.scrollIntoViewIfNeeded();
      // vstupní animace (transform) musí doběhnout, jinak prvek ujede zpod ukazatele
      await page.waitForTimeout(100);
      await settle(page);
      await target.hover();
      await page.waitForTimeout(300);
      await settle(page);
      expect(await layerOpacity(page, c), `${c.name}: hover myší nic nezvýraznil`).toBeGreaterThan(0);
      // plocha práce sahá až do rohu okna: odjet ze stránky pod ukazatelem
      if (await target.evaluate((el) => el.contains(document.elementFromPoint(2, 2)))) {
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      }
      await page.mouse.move(1, 1); // pryč z ovladače (roh okna)
      await page.mouse.move(2, 2);
      await page.waitForTimeout(300);
      await settle(page);
      expect(await layerOpacity(page, c), `${c.name}: zvýraznění po odjetí myší nezmizelo`).toBe(0);
    });

    test(`${c.name} – fokus z klávesnice`, async ({ page }) => {
      await page.goto(c.path);
      const target = page.locator(c.target).first();
      const focusEl = c.focus ? target.locator(c.focus).first() : target;
      const ringEl = c.ring?.within ? target.locator(c.ring.within).first() : target;
      await page.keyboard.press('Shift'); // poslední interakce = klávesnice → :focus-visible
      await focusEl.focus();
      expect(await focusEl.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
      const ring = await ringEl.evaluate((el, pseudo) => {
        const s = getComputedStyle(el, pseudo ?? null);
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
      }, c.ring?.pseudo);
      expect(ring.style, `${c.name}: fokus z klávesnice nemá viditelný obrys`).not.toBe('none');
      expect(ring.width).toBeGreaterThan(0);
    });
  }

  test('první Tab ukáže „Přeskočit na obsah“ a ten přesune fokus do obsahu', async ({ page }) => {
    await page.goto('');
    await page.keyboard.press('Tab');
    const skip = page.locator('.skip-link');
    await expect(skip).toBeFocused();
    const top = await skip.evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });
});

/* ------------------------------------------------------------------ */
/* 6. Jazyk                                                            */
/* ------------------------------------------------------------------ */

test.describe('přepnutí jazyka na místě', () => {
  test('texty, lang, title a adresa bez navigace; pozice zůstane; volba přežije reload', async ({ page }, info) => {
    const mobile = isMobile(info.project.name);
    await page.goto('');
    await page.waitForLoadState('load');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
    await expect(page.locator('[data-focus-text]')).toHaveText(CS_FOCUS, { useInnerText: true });

    await page.evaluate(() => {
      (window as any).__sameDocument = true;
      document.getElementById('prace')!.scrollIntoView({ behavior: 'instant' });
    });
    await page.waitForTimeout(150);
    // lišta se vrátí při posunu nahoru
    await page.evaluate(() => window.scrollBy({ top: -40, behavior: 'instant' }));
    await page.waitForTimeout(450);
    const before = await page.evaluate(() => ({
      top: document.getElementById('prace')!.getBoundingClientRect().top,
      history: history.length,
    }));
    await pressInPlace(page, '[data-lang-switch]', mobile);

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-focus-text]')).toHaveText(EN_FOCUS, { useInnerText: true });
    const after = await page.evaluate(() => ({
      same: (window as any).__sameDocument === true,
      path: location.pathname,
      history: history.length,
      title: document.title,
      titleEn: document.documentElement.dataset.titleEn,
      desc: document.querySelector('meta[name="description"]')!.getAttribute('content'),
      descEn: document.documentElement.dataset.descEn,
      switchLabel: document.querySelector('[data-lang-switch]')!.getAttribute('aria-label'),
      checked: document.querySelector('[data-lang-switch]')!.getAttribute('aria-checked'),
      nav: (document.querySelector('.nav-link') as HTMLElement).innerText.trim(),
    }));
    expect(after.same, 'přepnutí načetlo novou stránku').toBe(true);
    expect(after.path).toBe(`${BASE}en/`);
    expect(after.history, 'adresa se má měnit přes replaceState').toBe(before.history);
    expect(after.title).toBe(after.titleEn);
    expect(after.desc).toBe(after.descEn);
    expect(after.checked).toBe('true');
    expect(after.switchLabel).toMatch(/Language/);
    expect(after.nav).toBe('Work');
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => document.getElementById('prace')!.getBoundingClientRect().top)) - before.top), {
        message: 'sekce Práce se při přepnutí posunula',
        timeout: 2000,
      })
      .toBeLessThanOrEqual(2);
    // viditelné texty prací jsou anglické
    await expect(page.locator('#prace .work [data-l="en"]').first()).toBeVisible();
    await expect(page.locator('#prace .work [data-l="cs"]').first()).toBeHidden();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-focus-text]')).toHaveText(EN_FOCUS, { useInnerText: true });
    expect(new URL(page.url()).pathname).toBe(`${BASE}en/`);

    // zpět do češtiny
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pressInPlace(page, '[data-lang-switch]', mobile);
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
    expect(await page.evaluate(() => location.pathname)).toBe(BASE);
  });

  test('/en/ startuje anglicky, / česky (bez uložené volby)', async ({ page }) => {
    await page.goto('en/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-focus-text]')).toHaveText(EN_FOCUS, { useInnerText: true });
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('aria-checked', 'true');
    await page.goto('');
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
    await expect(page.locator('[data-focus-text]')).toHaveText(CS_FOCUS, { useInnerText: true });
  });

  test('uložená volba má přednost před adresou', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lang', 'en'));
    await page.goto('');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-focus-text]')).toHaveText(EN_FOCUS, { useInnerText: true });
    expect(new URL(page.url()).pathname).toBe(`${BASE}en/`);
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-lang-switch]')).toHaveAttribute('href', BASE);
  });

  test('mezerník na přepínači přepne jazyk', async ({ page }) => {
    await page.goto('');
    await page.locator('[data-lang-switch]').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

/* ------------------------------------------------------------------ */
/* 7. Lišta a video                                                    */
/* ------------------------------------------------------------------ */

test.describe('lišta', () => {
  const bottom = (page: Page) => page.locator('.site-header').evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  const to = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);

  test('při posunu dolů odjede, nahoru se vrátí a fokus z klávesnice ji ukáže', async ({ page }) => {
    for (const path of ['', DETAIL]) {
      await page.goto(path);
      await page.waitForLoadState('load');
      expect(await bottom(page)).toBe(64);
      await to(page, 900);
      await expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);
      await to(page, 700);
      await expect.poll(() => bottom(page)).toBe(64);
      await to(page, 1000);
      await expect.poll(() => bottom(page)).toBeLessThanOrEqual(0);
      await page.keyboard.press('Shift');
      await page.locator('.site-header .nav-link').first().focus();
      await expect.poll(() => bottom(page)).toBe(64);
    }
  });

  test('s omezeným pohybem stojí', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await page.waitForLoadState('load');
    await to(page, 1500);
    await page.waitForTimeout(400);
    expect(await bottom(page)).toBe(64);
  });

  test('odkaz dojede na sekci', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    await page.locator('.site-header a[href="#kontakt"]').click();
    await expect
      .poll(() => page.evaluate(() => document.getElementById('kontakt')!.getBoundingClientRect().top), { timeout: 8000 })
      .toBeLessThan(200);
  });

  test('na ostatních stránkách vedou odkazy na sekce úvodní stránky', async ({ page }) => {
    for (const l of LANGS) {
      await page.goto(l + DETAIL);
      const hrefs = await page.locator('.site-header .nav-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(hrefs).toEqual(['prace', 'dovednosti', 'profil', 'kontakt'].map((id) => `${BASE}${l}#${id}`));
      await expect(page.locator('.site-header .brand')).toHaveAttribute('href', BASE + l);
      // mimo úvod je e-mail v patičce
      await expect(page.locator('#paticka a[href^="mailto:"]')).toHaveCount(1);
    }
  });
});

test.describe('video až po kliknutí', () => {
  test('před kliknutím žádný iframe ani dotaz na YouTube, po kliknutí iframe na místě', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      if (/youtube|ytimg|vimeo/.test(r.url())) external.push(r.url());
    });
    await blockExternal(page);
    await page.goto('');
    await page.waitForLoadState('load');
    await scrollThrough(page);
    expect(external, 'YouTube se načetlo bez kliknutí').toEqual([]);
    await expect(page.locator('#ukazka iframe')).toHaveCount(0);
    const card = page.locator('#ukazka .video-full');
    // výška rozvržení (offsetHeight) – měřítko karty se mění s posunem
    const height = () => card.evaluate((el) => (el as HTMLElement).offsetHeight);
    const before = await height();
    await page.locator('#ukazka .video-poster').click();
    const frame = page.locator('#ukazka iframe');
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/.+autoplay=1/);
    await expect(frame).toHaveAttribute('title', /.+/);
    expect(await height(), 'karta videa změnila výšku').toBe(before);
  });
});

/* ------------------------------------------------------------------ */
/* Plynulost: karta videa, vstupní animace, obrázky, 3D v klidu          */
/* ------------------------------------------------------------------ */

/** Poloha karty videa v dokumentu (bez transformace) a výška viewportu. */
async function reelGeometry(page: Page) {
  return page.evaluate(() => {
    const card = document.querySelector('#ukazka .video-full') as HTMLElement;
    let top = 0;
    for (let n: HTMLElement | null = card; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
    return { top, vh: window.innerHeight };
  });
}

/** Posune na y (okamžitě) a po dvou snímcích vrátí měřítko karty videa. */
async function reelScaleAt(page: Page, y: number) {
  return page.evaluate(async (top) => {
    window.scrollTo({ top, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 80));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const v = getComputedStyle(document.querySelector('#ukazka .video-full')!).scale;
    return v === 'none' ? 1 : Number(v.split(' ')[0]);
  }, y);
}

test.describe('karta videa se při posunu zvětší', () => {
  test('měřítko na začátku průchodu < uprostřed < konec = 1; jen transform, CLS 0', async ({ page }, info) => {
    await watchShifts(page);
    const errors = collectErrors(page);
    await blockExternal(page);
    if (isMobile(info.project.name)) {
      const cdp = await page.context().newCDPSession(page);
      await touchMedia(cdp);
    }
    await page.goto('');
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    const { top, vh } = await reelGeometry(page);
    const layoutBefore = await page.locator('#ukazka .video-full').evaluate((el) => (el as HTMLElement).offsetWidth);

    const start = await reelScaleAt(page, top - vh + 4);
    const mid = await reelScaleAt(page, top - vh + vh * 0.35);
    const end = await reelScaleAt(page, top - vh * 0.1);
    expect(start, 'na začátku průchodu je karta zmenšená').toBeLessThan(0.9);
    // počáteční měřítko podle tokenu (o 15 % výraznější než v PR #5: telefon 0,839, desktop 0,816)
    expect(start, 'počáteční měřítko karty neodpovídá tokenu').toBeCloseTo(isMobile(info.project.name) ? 0.839 : 0.816, 2);
    expect(mid - start, 'uprostřed průchodu je karta větší než na začátku').toBeGreaterThan(0.03);
    expect(mid, 'uprostřed ještě není v plné velikosti').toBeLessThan(0.999);
    expect(end, 'na konci průchodu je karta v plné velikosti').toBeGreaterThanOrEqual(0.999);
    // zpět nahoru: zase zmenšená (řízené polohou, ne jednorázově)
    expect(await reelScaleAt(page, top - vh + 4)).toBeLessThan(0.9);

    // rozvržení se nemění (šířka karty stejná), žádný posun rozvržení
    expect(await page.locator('#ukazka .video-full').evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(layoutBefore);
    if (isMobile(info.project.name)) {
      // telefon: karta dojede na plnou šířku obrazovky
      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      expect(Math.abs(layoutBefore - vw), 'karta na telefonu není na plnou šířku').toBeLessThanOrEqual(1);
    }
    const shifts = await page.evaluate(() => (window as any).__shifts as { value: number }[]);
    expect(shifts.reduce((s, e) => s + e.value, 0), `posun rozvržení: ${JSON.stringify(shifts)}`).toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('s prefers-reduced-motion je karta rovnou v cílové velikosti', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await page.waitForLoadState('load');
    const { top, vh } = await reelGeometry(page);
    expect(await reelScaleAt(page, top - vh + 4)).toBe(1);
    expect(await reelScaleAt(page, top - vh + vh * 0.35)).toBe(1);
  });
});

test.describe('vstupní animace a obrázky', () => {
  test('odhalení jen přes opacity a transform; will-change po doběhnutí zmizí', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    expect(await page.evaluate(() => document.documentElement.classList.contains('motion'))).toBe(true);
    // první snímky po spuštění skriptu se skrývá bez přechodu (html.motion-init)
    await expect(page.locator('html')).not.toHaveClass(/motion-init/);
    const props = await page.evaluate(() => {
      const out = new Set<string>();
      for (const el of document.querySelectorAll('[data-reveal]')) {
        getComputedStyle(el).transitionProperty.split(',').forEach((p) => out.add(p.trim()));
      }
      return [...out].sort();
    });
    expect(props, 'vstupní animace mění i jiné vlastnosti než opacity/transform').toEqual(
      props.filter((p) => p === 'opacity' || p === 'transform'),
    );

    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(2500);
    const state = await page.evaluate(() => {
      const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].filter((e) => e.getClientRects().length);
      return {
        notIn: els.filter((e) => !e.classList.contains('is-in')).length,
        willChange: els.filter((e) => getComputedStyle(e).willChange !== 'auto').map((e) => e.className),
      };
    });
    expect(state.notIn, 'po projetí zůstalo něco skryté').toBe(0);
    expect(state.willChange, 'will-change zůstalo po doběhnutí animace').toEqual([]);
  });

  test('obrázky: pevné rozměry, async dekódování, po načtení vidět', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    const imgs = await page.locator('main img').evaluateAll((els) =>
      els.map((e) => {
        const i = e as HTMLImageElement;
        return { src: i.currentSrc || i.src, w: i.getAttribute('width'), h: i.getAttribute('height'), dec: i.decoding };
      }),
    );
    expect(imgs.length).toBeGreaterThan(0);
    for (const i of imgs) {
      expect(i.w && i.h, `${i.src}: chybí width/height`).toBeTruthy();
      expect(i.dec, `${i.src}: chybí decoding="async"`).toBe('async');
    }
    await scrollThrough(page);
    await page.locator('#prace .work').last().scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLImageElement>('img[data-img]')]
            .filter((i) => i.getClientRects().length && i.complete && !i.classList.contains('is-loaded'))
            .map((i) => i.src),
        ),
      )
      .toEqual([]);
  });
});

test.describe('3D místa', () => {
  test('?3d=off: 3D se nepřipojí, zůstane statický fallback, konzole bez chyb', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('?3d=off');
    await page.waitForLoadState('load');
    await scrollThrough(page);
    await page.waitForTimeout(1000);
    for (const slot of Object.keys(SLOTS)) {
      const el = page.locator(`[data-model-slot="${slot}"]`);
      await expect(el).toHaveAttribute('data-slot-state', 'off');
      await expect(el.locator('canvas')).toHaveCount(0);
      await expect(el.locator('.model-fallback')).toBeVisible();
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('nahoře se žádné místo nepřipojuje, scéna v kontaktu až s předstihem před ním', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    await page.waitForTimeout(3000);
    const contact = page.locator('[data-model-slot="hero"]');
    for (const slot of Object.keys(SLOTS)) {
      await expect(page.locator(`[data-model-slot="${slot}"]`)).not.toHaveAttribute('data-slot-state', /.+/);
    }
    await contact.scrollIntoViewIfNeeded();
    await expect(contact).toHaveAttribute('data-slot-state', /.+/, { timeout: 20_000 });
  });

  test('čekání nahoře stránky pojistku fallbacku nespustí (scéna pak naběhne do klidné plochy)', async ({ page }) => {
    await blockExternal(page);
    await page.goto('?3d=software');
    await page.waitForLoadState('load');
    await page.waitForTimeout(9000);
    await expect(page.locator('html')).toHaveClass(/\bwill-3d\b/);
  });
});

/* ------------------------------------------------------------------ */
/* Křivka vykreslovaná s posunem                                       */
/* ------------------------------------------------------------------ */

/** Stav křivky: průběh, začátek a konec (vůči <main>) a kde mají být podle sekcí. */
async function splineState(page: Page) {
  return page.evaluate(() => {
    const top = (el: HTMLElement) => {
      let y = 0;
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
      return y;
    };
    const s = document.querySelector<HTMLElement>('[data-spline]')!;
    const main = document.querySelector<HTMLElement>('main')!;
    const video = document.querySelector<HTMLElement>('[data-reel]')!;
    const end = document.querySelector<HTMLElement>('#prace .works-all .btn')!;
    return {
      hidden: s.hidden,
      progress: Number(s.dataset.progress ?? 'NaN'),
      from: Number(s.dataset.from ?? 'NaN'),
      to: Number(s.dataset.to ?? 'NaN'),
      start: top(video) - top(main) + video.offsetHeight * 0.4,
      endTop: top(end) - top(main),
      endBottom: top(end) - top(main) + end.offsetHeight,
      chunks: s.querySelectorAll('svg').length,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

/** Posune okamžitě na y a počká, až se průběh křivky ustálí (dojezd). */
async function splineAt(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
  let prev = -1;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100);
    const p = (await splineState(page)).progress;
    if (p === prev) return p;
    prev = p;
  }
  return prev;
}

/** Křivka sedí na sekce: začíná za videem a končí u tlačítka „Další projekty“. */
function expectFits(s: Awaited<ReturnType<typeof splineState>>, label: string) {
  expect(Math.abs(s.from - s.start), `${label}: začátek křivky není za videem`).toBeLessThanOrEqual(2);
  expect(s.to, `${label}: konec křivky nad tlačítkem`).toBeGreaterThanOrEqual(s.endTop);
  expect(s.to, `${label}: konec křivky pod tlačítkem`).toBeLessThanOrEqual(s.endBottom);
  expect(s.chunks, `${label}: křivka není rozdělená na úseky`).toBeGreaterThan(3);
}

test.describe('křivka při posunu', () => {
  test('průběh 0 → mezi → 1, při posunu zpět klesá; CLS 0, bez přetečení, konzole bez chyb', async ({ page }) => {
    await watchShifts(page);
    const errors = collectErrors(page);
    await blockExternal(page);
    await page.goto('');
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    const s0 = await splineState(page);
    expect(s0.hidden, 'křivka se neukázala').toBe(false);
    expectFits(s0, 'po načtení');
    const vh = page.viewportSize()!.height;
    const geo = await page.evaluate(() => {
      const top = (el: HTMLElement) => {
        let y = 0;
        for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
        return y;
      };
      const r = document.querySelector<HTMLElement>('[data-reel]')!;
      const w = document.querySelector<HTMLElement>('#prace')!;
      return { reel: top(r) + r.offsetHeight / 2, workEnd: top(w) + w.offsetHeight };
    });
    expect(await splineAt(page, 0), 'na začátku stránky má být průběh 0').toBe(0);
    const mid = await splineAt(page, geo.reel - vh * 0.62);
    expect(mid, 'uprostřed (u karty videa)').toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(await splineAt(page, geo.workEnd), 'na konci úseku').toBe(1);
    const back = await splineAt(page, geo.reel - vh * 0.62);
    expect(back, 'při posunu zpět průběh klesá').toBeLessThan(1);
    expect(Math.abs(back - mid)).toBeLessThan(0.02);
    expect(await splineAt(page, 0)).toBe(0);
    const s1 = await splineState(page);
    expect(s1.overflowX, 'vodorovný posuvník').toBeLessThanOrEqual(0);
    const shifts = await page.evaluate(() => (window as any).__shifts as { value: number }[]);
    expect(shifts.reduce((a, e) => a + e.value, 0), 'posun rozvržení').toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('po změně velikosti okna a po přepnutí jazyka se křivka přepočítá', async ({ page }) => {
    await page.goto('');
    await page.waitForLoadState('load');
    expectFits(await splineState(page), 'po načtení');
    const vp = page.viewportSize()!;
    await page.setViewportSize({ width: Math.round(vp.width * 0.8), height: vp.height });
    await page.waitForTimeout(400);
    const r = await splineState(page);
    expectFits(r, 'po změně velikosti');
    expect(r.overflowX, 'vodorovný posuvník').toBeLessThanOrEqual(0);
    await page.setViewportSize(vp);
    await page.waitForTimeout(400);
    const before = await splineState(page);
    await page.locator('[data-lang-switch]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.waitForTimeout(400);
    const after = await splineState(page);
    expectFits(after, 'po přepnutí jazyka');
    // jiná délka textu → jiná výška sekcí → jiný konec křivky
    if (after.endTop !== before.endTop) expect(after.to).not.toBe(before.to);
  });

  test('s prefers-reduced-motion se křivka neukazuje', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await page.waitForLoadState('load');
    await page.waitForTimeout(300);
    const s = await splineState(page);
    expect(s.hidden).toBe(true);
    expect(s.chunks).toBe(0);
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('křivka se neukazuje', async ({ page }) => {
      await page.goto('');
      await expect(page.locator('[data-spline]')).toBeHidden();
    });
  });
});

/* ------------------------------------------------------------------ */
/* 3D bez probliknutí ozdobného fallbacku                              */
/* ------------------------------------------------------------------ */

interface FallbackWatch {
  bad: string[];
  first: Record<string, number>;
  last: Record<string, number>;
  shifts: number;
}

/**
 * Od prvního snímku (rAF ještě před DOMContentLoaded) sleduje ozdobný fallback 3D míst:
 * `first` = jeho viditelnost v prvním snímku, kdy místo existuje; `bad` = snímky, kdy byl
 * vidět, ačkoli 3D má poběžet (html.will-3d) a místo není unsupported / off / late.
 */
async function watchFallback(page: Page) {
  await page.addInitScript(() => {
    const w: FallbackWatch = { bad: [], first: {}, last: {}, shifts: 0 };
    (window as unknown as { __fb: FallbackWatch }).__fb = w;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.shifts += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
    const loop = () => {
      const will3d = document.documentElement.classList.contains('will-3d');
      for (const s of document.querySelectorAll<HTMLElement>('[data-model-slot]')) {
        const f = s.querySelector('.model-fallback');
        if (!f) continue;
        const cs = getComputedStyle(f);
        const shown = cs.visibility === 'hidden' || cs.display === 'none' ? 0 : Number(cs.opacity);
        const name = s.dataset.modelSlot!;
        const st = s.dataset.slotState ?? '';
        if (!(name in w.first)) w.first[name] = shown;
        w.last[name] = shown;
        const allowed = st === 'unsupported' || st === 'off' || 'late' in s.dataset;
        if (will3d && !allowed && shown > 0.01 && w.bad.length < 20) w.bad.push(`${name} [${st || '—'}] opacity ${shown}`);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

const fb = (page: Page) => page.evaluate(() => (window as unknown as { __fb: FallbackWatch }).__fb);

test.describe('3D bez probliknutí fallbacku', () => {
  test('3D poběží (?3d=software): fallback nikdy vidět, scéna naběhne do klidné plochy, CLS 0', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = collectErrors(page);
    await blockExternal(page);
    await watchFallback(page);
    await page.goto('?3d=software');
    await expect(page.locator('html')).toHaveClass(/\bwill-3d\b/);
    // ani při posunu k místům fallback neproblikne
    for (const name of Object.keys(SLOTS)) {
      const el = page.locator(`[data-model-slot="${name}"]`);
      await el.scrollIntoViewIfNeeded();
      await expect(el).toHaveAttribute('data-slot-state', /placeholder|model/, { timeout: 60_000 });
      await expect.poll(() => el.locator('canvas').evaluate((c) => Number(getComputedStyle(c).opacity)), { timeout: 10_000 }).toBeGreaterThan(0.99);
    }
    const w = await fb(page);
    const late = await page.locator('[data-model-slot][data-late]').count();
    if (late) test.info().annotations.push({ type: 'pozor', description: `scéna nenaběhla do 8 s u ${late} míst (pomalé softwarové WebGL v CI)` });
    expect(w.bad, 'ozdobný fallback byl vidět, ačkoli 3D běží').toEqual([]);
    expect(w.first.hero, 'v prvním snímku má být jen klidná plocha').toBe(0);
    expect(w.shifts, 'posun rozvržení').toBe(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  const noThreeCases = [
    { name: 'bez WebGL', path: '', noWebGL: true },
    { name: 'softwarové WebGL bez přepínače', path: '', noWebGL: false },
    { name: '?3d=off', path: '?3d=off', noWebGL: false },
  ];
  for (const c of noThreeCases) {
    test(`${c.name}: ozdobný fallback je vidět od prvního snímku`, async ({ page }) => {
      const errors = collectErrors(page);
      await blockExternal(page);
      if (c.noWebGL) await disableWebGL(page);
      await watchFallback(page);
      await page.goto(c.path);
      await page.waitForLoadState('load');
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.classList.contains('will-3d'))).toBe(false);
      const w = await fb(page);
      for (const name of Object.keys(SLOTS)) {
        expect(w.first[name], `${name}: fallback v prvním snímku`).toBe(1);
        expect(w.last[name], `${name}: fallback zmizel`).toBe(1);
      }
      expect(w.shifts).toBe(0);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  test('3D mělo poběžet, ale modul vrátí unsupported: fallback se měkce ukáže', async ({ page }) => {
    await blockExternal(page);
    // WebGL jde jen během parsování (inline test v <head>), 3D modul (běží po něm) ho už nedostane
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: (...a: unknown[]) => unknown };
      const orig = proto.getContext;
      proto.getContext = function (this: HTMLCanvasElement, type: unknown, ...rest: unknown[]) {
        if (/webgl/i.test(String(type)) && document.readyState !== 'loading') return null;
        return orig.call(this, type, ...rest);
      };
    });
    await watchFallback(page);
    await page.goto('?3d=software');
    await expect(page.locator('html')).toHaveClass(/\bwill-3d\b/);
    const hero = page.locator('[data-model-slot="hero"]');
    await hero.scrollIntoViewIfNeeded();
    await expect(hero).toHaveAttribute('data-slot-state', 'unsupported', { timeout: 20_000 });
    await expect
      .poll(() => hero.locator('.model-fallback').evaluate((f) => Number(getComputedStyle(f).opacity)), { timeout: 5_000 })
      .toBe(1);
    const w = await fb(page);
    expect(w.first.hero, 'před rozhodnutím modulu jen klidná plocha').toBe(0);
    expect(w.bad).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* 8. Detail projektu, výpis, odkazy                                   */
/* ------------------------------------------------------------------ */

test.describe('detail projektu', () => {
  test('z práce na detail a zpět na #prace, jazyk na místě', async ({ page }, info) => {
    const mobile = isMobile(info.project.name);
    await page.goto('');
    await page.locator('#prace .how').first().click();
    await page.waitForURL(`**${BASE}projects/**`);
    await expect(page.locator('h1:visible')).toHaveCount(1);
    const back = page.locator('.back a:visible');
    await expect(back).toHaveAttribute('href', `${BASE}#prace`);
    const path = new URL(page.url()).pathname;

    await page.evaluate(() => ((window as any).__sameDocument = true));
    await pressInPlace(page, '[data-lang-switch]', mobile);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await page.evaluate(() => (window as any).__sameDocument)).toBe(true);
    expect(await page.evaluate(() => location.pathname)).toBe(path.replace(BASE, `${BASE}en/`));
    await expect(page.locator('.back a:visible')).toHaveAttribute('href', `${BASE}en/#prace`);
    const enTitle = (await page.locator('h1:visible').innerText()).trim().replace(/\s+/g, ' ');
    expect(await page.title()).toContain(enTitle);

    await page.locator('.back a:visible').click();
    await page.waitForURL((u) => u.pathname + u.hash === `${BASE}en/#prace`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect
      .poll(() => page.evaluate(() => document.getElementById('prace')!.getBoundingClientRect().top), { timeout: 5000 })
      .toBeLessThan(250);
  });

  test('další projekt vede na jiný detail', async ({ page }) => {
    await page.goto(DETAIL);
    const href = await page.locator('.next-card').getAttribute('href');
    expect(href).toMatch(new RegExp(`^${BASE}projects/[^/]+/$`));
    expect(href).not.toBe(`${BASE}${DETAIL}`);
    await page.locator('.next-card').click();
    await page.waitForURL(`**${href}`);
    await expect(page.locator('h1:visible')).toHaveCount(1);
  });

  test('video na detailu se načte až po kliknutí', async ({ page }) => {
    await blockExternal(page);
    await page.goto(DETAIL);
    await expect(page.locator('main iframe')).toHaveCount(0);
    await page.locator('main .video-poster:visible').first().click();
    await expect(page.locator('main iframe')).toHaveCount(1);
  });
});

test.describe('výpis projektů', () => {
  test('hlavní projekty, počet odpovídá, karty vedou na detail', async ({ page }) => {
    await page.goto('projects/');
    const n = await page.locator('[data-project-list] > li').count();
    expect(n).toBe(12);
    await expect(page.locator('#projects-title .count')).toContainText(String(n));
    const hrefs = await page.locator('[data-project-list] .title a:visible').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    expect(hrefs).toHaveLength(n);
    for (const h of hrefs) expect(h).toMatch(new RegExp(`^${BASE}projects/[^/]+/$`));
  });
});

test.describe('odkazy', () => {
  test.beforeEach(({}, info) => test.skip(isMobile(info.project.name), 'stačí jednou (desktop)'));

  test('všechny interní odkazy vrací 200 a kotvy existují', async ({ page }) => {
    test.setTimeout(180_000);
    const seen = new Set<string>();
    const queue = [BASE, `${BASE}en/`];
    const broken: string[] = [];
    const collect = () =>
      page.evaluate(() => {
        const out: string[] = [];
        for (const el of document.querySelectorAll('a[href], [data-cs-href], [data-en-href], link[rel~="icon"], link[rel="alternate"], link[rel="canonical"], link[rel="preload"]')) {
          for (const attr of ['href', 'data-cs-href', 'data-en-href']) {
            const v = el.getAttribute(attr);
            if (v && !v.startsWith('mailto:')) out.push(new URL(v, location.href).href);
          }
        }
        for (const el of document.querySelectorAll('img[src]')) out.push(new URL(el.getAttribute('src')!, location.href).href);
        for (const el of document.querySelectorAll('img[srcset]')) {
          for (const part of el.getAttribute('srcset')!.split(',')) out.push(new URL(part.trim().split(/\s+/)[0], location.href).href);
        }
        return out;
      });

    while (queue.length) {
      const path = queue.shift()!;
      if (seen.has(path)) continue;
      seen.add(path);
      const res = await page.goto(path);
      if (!res || res.status() !== 200) {
        broken.push(`${path}: ${res?.status()}`);
        continue;
      }
      for (const href of await collect()) {
        const u = new URL(href);
        const local = u.origin === new URL(page.url()).origin || u.href.startsWith(`https://micin360.github.io${BASE}`);
        if (!local) continue;
        const p = u.pathname;
        if (u.hash && u.hash.length > 1) {
          const key = `#${p}${u.hash}`;
          if (!seen.has(key)) {
            seen.add(key);
            const html = await page.request.get(p).then((r) => (r.ok() ? r.text() : ''));
            if (!html.includes(`id="${u.hash.slice(1)}"`)) broken.push(`${path} → ${p}${u.hash}: kotva nenalezena`);
          }
        }
        if (/\.[a-z0-9]{2,5}$/i.test(p)) {
          if (!seen.has(p)) {
            seen.add(p);
            const r = await page.request.get(p);
            if (!r.ok()) broken.push(`${path} → ${p}: ${r.status()}`);
          }
        } else if (p.startsWith(BASE) && !seen.has(p)) {
          queue.push(p);
        }
      }
    }
    expect(broken).toEqual([]);
    expect(seen.size).toBeGreaterThan(40);
  });
});
