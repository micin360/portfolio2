/**
 * Pásy ukázek u oblastí „Co dělám“ (src/components/SampleCarousel.astro, data src/lib/service-samples.ts):
 *   - správné ukázky ve správném pořadí, každá je celá odkazem na detail, název je vidět u obrázku
 *   - neoficiální studie to říkají i tady; nic skrytého se neodkazuje
 *   - obrázek se vejde do výšky pásu, má předem vyhrazené místo a neuřízne to podstatné
 *   - prst: tah do strany posune pás a ne stránku, svislý tah přes pás posune stránku a ne pás
 *   - myš: tlačítka a vodorovný pohyb touchpadu; klávesnice: Tab a šipky
 *   - posun rozvržení 0, bez JS a s omezeným pohybem jde všechno taky
 */
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { freeScroll, settledY, swipe, touchMedia } from './scroll';

const HOME = '?3d=off';
const BASE = '/portfolio2/';
const CAROUSEL = '#dovednosti [data-carousel]';

/** Ukázky v pořadí oblastí ze SERVICES. */
const SAMPLES = [
  ['cosmetic-bottles', 'button-device', 'car-body-detail'],
  ['pyrofx', 'cards-tuck-out', 'boiling-water', 'custom-cloth-solver'],
  ['anim-retargeting-rigging-skinning', 'snow-master-material', 'lilith-sculpting', 'cartoony'],
  ['geo-nodes-booleans', 'uv-manipulation', 'cosmetic-bottles'],
];
/** Pás, který se nevejde na žádnou šířku z testů. */
const LONG = 2;
/** Jiný název než název projektu. */
const LABELS: Record<string, Record<string, string>> = {
  cs: { '3/cosmetic-bottles': 'Etikety lahviček' },
  en: { '3/cosmetic-bottles': 'Bottle labels' },
};
const NOTES: Record<string, Record<string, RegExp>> = {
  cs: {
    'cosmetic-bottles': /neoficiální koncept.*CHVRCHES/,
    'button-device': /Neoficiální studie, bez spojení se značkou Teenage Engineering/,
    'car-body-detail': /Neoficiální studie, bez spojení se značkou Porsche/,
  },
  en: {
    'cosmetic-bottles': /unofficial concept.*CHVRCHES/,
    'button-device': /unofficial study with no connection to the Teenage Engineering/,
    'car-body-detail': /unofficial study with no connection to the Porsche/,
  },
};

const source = (lang: string, slug: string) => readFileSync(`src/content/projects/${lang}/${slug}.md`, 'utf8');
const field = (lang: string, slug: string, name: string) => source(lang, slug).match(new RegExp(`^${name}: "?(.+?)"?\\r?$`, 'm'))?.[1] ?? '';

const isPhone = (project: string) => project === 'android';
const carousel = (page: Page, i: number) => page.locator(CAROUSEL).nth(i);
const trackOf = (c: Locator) => c.locator('[data-carousel-track]');

/** Počká, až se pás zastaví, a vrátí jeho vodorovnou polohu. */
const settledX = (track: Locator) =>
  track.evaluate(async (el) => {
    let prev = -1;
    let same = 0;
    for (let i = 0; i < 80 && same < 4; i++) {
      await new Promise((r) => setTimeout(r, 60));
      same = Math.abs(el.scrollLeft - prev) < 0.5 ? same + 1 : 0;
      prev = el.scrollLeft;
    }
    return el.scrollLeft;
  });

/** Kde se pás může zastavit. */
const stopsOf = (track: Locator) =>
  track.evaluate((el) => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft);
    const max = el.scrollWidth - el.clientWidth;
    return [...el.children].map((li) => Math.min(max, (li as HTMLElement).offsetLeft - pad));
  });

const near = (got: number, want: number, why: string) => expect(Math.abs(got - want), `${why}: ${got} místo ${want}`).toBeLessThanOrEqual(2);

/** Ukáže pás uprostřed okna a počká, až se stránka uklidní. */
async function show(page: Page, i: number) {
  const c = carousel(page, i);
  await c.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await settledY(page);
  await expect(c).toBeInViewport({ ratio: 0.9 });
  return c;
}

/** Tah prstem z bodu do bodu; na konci prst zastaví, takže švih nedojíždí. */
async function drag(page: Page, cdp: CDPSession, from: [number, number], to: [number, number]) {
  let time = Date.now() / 1000;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: Math.round(p[0]), y: Math.round(p[1]), id: 1 }] : [], timestamp: time });
  const steps = 12;
  await touch('touchStart', from);
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(16);
    time += 0.016;
    await touch('touchMove', [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
  }
  await page.waitForTimeout(200);
  time += 0.2;
  await touch('touchMove', [to[0] + 1, to[1]]);
  time += 0.004;
  await touch('touchEnd');
}

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as any).__cls = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as any[]) {
        (window as any).__cls.push([e.value, ...e.sources.map((s: any) => s.node?.className || s.node?.nodeName)].join(' '));
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
const shifts = (page: Page) => page.evaluate(() => (window as any).__cls as string[]);

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
});

test.describe('obsah', () => {
  for (const [path, lang] of [['', 'cs'], ['en/', 'en']] as const) {
    test(`/${path}: ukázky, názvy, odkazy a upozornění`, async ({ page }) => {
      await page.goto(path + HOME);
      await expect(page.locator(CAROUSEL)).toHaveCount(SAMPLES.length);
      for (const [i, slugs] of SAMPLES.entries()) {
        const c = carousel(page, i);
        await expect(c).toHaveAttribute('aria-label', /\S/);
        const links = c.locator('.item > a');
        expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(slugs.map((s) => `${BASE}${path}projects/${s}/`));
        for (const [k, slug] of slugs.entries()) {
          const link = links.nth(k);
          expect(source('cs', slug) + source('en', slug), `${slug} je skrytý`).not.toMatch(/^draft: true/m);
          await expect(link.locator('.name'), slug).toHaveText(LABELS[lang][`${i}/${slug}`] ?? field(lang, slug, 'title'), { useInnerText: true });
          await expect(link.locator('.name')).toBeVisible();
          await expect(link.locator('img')).toHaveAttribute('alt', /\S{3}/);
          // každý projekt s upozorněním ho má i tady
          const note = NOTES[lang][slug];
          expect(Boolean(note), `${slug}: upozornění v textech projektu a v testu se liší`).toBe(Boolean(field(lang, slug, 'note')));
          await expect(link.locator('.note')).toHaveCount(note ? 1 : 0);
          if (note) await expect(link.locator('.note')).toHaveText(note, { useInnerText: true });
        }
      }
    });
  }

  test('klepnutí kamkoli na ukázku otevře detail, video se tu nepřehrává', async ({ page }) => {
    await page.goto(HOME);
    await page.waitForLoadState('load');
    await expect(page.locator(`${CAROUSEL} :is(iframe, video)`)).toHaveCount(0);
    const c = await show(page, 1);
    await c.locator('.item').first().locator('.frame').click();
    await expect(page).toHaveURL(/projects\/pyrofx\/$/);
  });
});

test.describe('rozměry', () => {
  const SIZES = [
    { width: 360, height: 740 },
    { width: 393, height: 852 },
    { width: 844, height: 390 },
    { width: 1366, height: 650 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ];
  for (const size of SIZES) {
    test(`${size.width} × ${size.height}: obrázky i popisky celé, podstatné z obrázku je vidět`, async ({ page }, info) => {
      test.skip(size.width <= 844 !== isPhone(info.project.name), 'jiné zařízení');
      await page.setViewportSize(size);
      await freeScroll(page);
      await page.goto(HOME);
      await page.waitForLoadState('load');
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < SAMPLES.length; i++) {
        const c = await show(page, i);
        const got = await c.evaluate(async (root) => {
          const track = root.querySelector<HTMLElement>('[data-carousel-track]')!;
          const box = track.getBoundingClientRect();
          const items = [];
          for (const li of track.querySelectorAll<HTMLElement>('.item')) {
            const img = li.querySelector('img')!;
            img.loading = 'eager';
            await img.decode();
            const [item, frame, caption] = [li, li.querySelector('.frame')!, li.querySelector<HTMLElement>('.caption')!].map((e) => e.getBoundingClientRect());
            const text = document.createRange();
            text.selectNodeContents(li.querySelector('.caption')!);
            const t = text.getBoundingClientRect();
            const css = getComputedStyle(li);
            items.push({
              slug: li.dataset.sample!,
              left: item.left - box.left,
              right: item.right - box.left,
              inside: item.top >= box.top - 0.5 && item.bottom <= box.bottom + 0.5,
              textInside: t.right <= caption.right + 1 && t.bottom <= box.bottom + 0.5 && t.top >= box.top - 0.5,
              ratio: frame.width / frame.height,
              height: frame.height,
              lo: Number(css.getPropertyValue('--lo')),
              hi: Number(css.getPropertyValue('--hi')),
              natural: img.naturalWidth / img.naturalHeight,
              attrs: Number(img.getAttribute('width')) / Number(img.getAttribute('height')),
            });
          }
          return { items, width: box.width, height: box.height, room: root.parentElement!.getBoundingClientRect().height };
        });
        expect(got.height, 'pás nemá výšku od rodiče').toBeGreaterThan(100);
        expect(got.height, 'pás přetéká z rodiče').toBeLessThanOrEqual(got.room + 0.5);
        for (const s of got.items) {
          expect(s.inside, `${s.slug}: ukázka přečnívá z pásu`).toBe(true);
          expect(s.textInside, `${s.slug}: popisek je uříznutý`).toBe(true);
          expect(s.height, `${s.slug}: obrázek je moc malý`).toBeGreaterThan(60);
          expect(Math.abs(s.natural / s.attrs - 1), `${s.slug}: jiné rozměry v HTML než v souboru`).toBeLessThan(0.02);
          expect(s.ratio, `${s.slug}: výřez ořezává podstatné`).toBeGreaterThanOrEqual(s.lo * 0.99);
          expect(s.ratio, `${s.slug}: výřez ořezává podstatné`).toBeLessThanOrEqual(s.hi * 1.01);
        }
        // první ukázka je celá a na telefonu na výšku zprava kouká další (jinde může okraj padnout do mezery)
        expect(got.items[0].right).toBeLessThanOrEqual(got.width);
        if (size.width < 500) {
          expect(got.items.some((s) => s.left < got.width - 8 && s.right > got.width), 'zprava nekouká další ukázka').toBe(true);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'vodorovný posuvník').toBeLessThanOrEqual(0);
    });
  }
});

test.describe('prst', () => {
  test.beforeEach(({}, info) => test.skip(!isPhone(info.project.name), 'jen telefon'));

  const open = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page);
    await touchMedia(cdp);
    await page.goto(HOME);
    await page.waitForLoadState('load');
    return cdp;
  };

  test('tah do strany posune pás o ukázku, stránka zůstane stát; tlačítka tu nejsou', async ({ page }) => {
    const cdp = await open(page);
    const c = await show(page, LONG);
    const track = trackOf(c);
    await expect(c.locator('[data-carousel-next]')).toBeHidden();
    const y = await page.evaluate(() => scrollY);
    const box = (await track.boundingBox())!;
    const stops = await stopsOf(track);
    expect(stops[1]).toBeGreaterThan(50);
    const [right, left, mid] = [box.x + box.width * 0.85, box.x + box.width * 0.15, box.y + box.height / 2];
    // prst nejede přesně vodorovně
    await drag(page, cdp, [right, mid], [left, mid - 25]);
    const x = await settledX(track);
    expect(x, 'pás se neposunul').toBeGreaterThanOrEqual(stops[1] - 2);
    expect(Math.min(...stops.map((s) => Math.abs(s - x))), 'pás nestojí na ukázce').toBeLessThanOrEqual(2);
    near(await settledY(page), y, 'stránka při tahu do strany');
    await drag(page, cdp, [left, mid], [right, mid + 25]);
    expect(await settledX(track), 'pás se nevrátil').toBeLessThan(x - 50);
    near(await settledY(page), y, 'stránka při tahu zpátky');
  });

  test('tah za konec pásu neposune stránku ani neodejde z ní', async ({ page }) => {
    const cdp = await open(page);
    const c = await show(page, LONG);
    const track = trackOf(c);
    const y = await page.evaluate(() => scrollY);
    const box = (await track.boundingBox())!;
    const mid = box.y + box.height / 2;
    await drag(page, cdp, [box.x + box.width * 0.2, mid], [box.x + box.width * 0.85, mid]);
    near(await settledX(track), 0, 'začátek pásu');
    near(await settledY(page), y, 'stránka');
    await expect(page).toHaveURL(new RegExp(`${BASE}\\?3d=off$`));
  });

  test('svislý tah přes pás posune stránku, pás ne', async ({ page }) => {
    const cdp = await open(page);
    const c = await show(page, 1);
    const track = trackOf(c);
    const y = await page.evaluate(() => scrollY);
    // švih začíná uprostřed pásu
    const H = page.viewportSize()!.height;
    const box = (await track.boundingBox())!;
    expect(box.y).toBeLessThan(H * 0.7);
    expect(box.y + box.height).toBeGreaterThan(H * 0.74);
    await swipe(page, cdp, H * 0.45);
    expect(await settledY(page), 'stránka se přes pás neposunula').toBeGreaterThan(y + 100);
    near(await track.evaluate((el) => el.scrollLeft), 0, 'pás');
  });
});

test.describe('myš a klávesnice', () => {
  test.beforeEach(({}, info) => test.skip(isPhone(info.project.name), 'jen počítač'));

  const open = async (page: Page) => {
    await page.goto(HOME);
    await page.waitForLoadState('load');
    await page.waitForFunction(() => '__lenis' in window);
  };

  test('tlačítka: krok po ukázkách tam i zpět, na kraji zešednou a neodejdou z fokusu', async ({ page }) => {
    await open(page);
    const c = await show(page, LONG);
    const track = trackOf(c);
    const [prev, next] = [c.locator('[data-carousel-prev]'), c.locator('[data-carousel-next]')];
    for (const b of [prev, next]) {
      await expect(b).toBeVisible();
      const box = (await b.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      await expect(b).toHaveAttribute('aria-label', /\S/);
    }
    await expect(prev).toHaveAttribute('aria-disabled', 'true');
    await expect(next).toHaveAttribute('aria-disabled', 'false');
    const y = await page.evaluate(() => scrollY);
    const stops = [...new Set((await stopsOf(track)).map(Math.round))];
    await next.click();
    near(await settledX(track), stops[1], 'další ukázka');
    await expect(prev).toHaveAttribute('aria-disabled', 'false');
    // dva rychlé stisky = dvě ukázky
    await prev.click();
    near(await settledX(track), 0, 'předchozí ukázka');
    await page.waitForTimeout(900);
    await next.evaluate((b: HTMLElement) => {
      b.click();
      b.click();
    });
    near(await settledX(track), stops[Math.min(2, stops.length - 1)], 'dva stisky');
    await next.focus();
    for (let i = 0; i < SAMPLES[LONG].length; i++) {
      await page.keyboard.press('Enter');
      await settledX(track);
    }
    near(await settledX(track), stops[stops.length - 1], 'konec pásu');
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(next).toBeFocused();
    // na konci tlačítka nezakrývají poslední ukázku
    const free = await c.evaluate((root) => {
      const last = root.querySelector('.item:last-child')!.getBoundingClientRect();
      return root.querySelector('[data-carousel-prev]')!.getBoundingClientRect().left - last.right;
    });
    expect(free).toBeGreaterThanOrEqual(0);
    near(await settledY(page), y, 'stránka při ovládání pásu');
  });

  test('vodorovný pohyb touchpadu posune pás, svislé kolečko stránku', async ({ page }) => {
    await open(page);
    const c = await show(page, LONG);
    const track = trackOf(c);
    const y = await page.evaluate(() => scrollY);
    const box = (await track.boundingBox())!;
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
    // prst na touchpadu nikdy nejede přesně vodorovně
    for (let i = 0; i < 6; i++) await page.mouse.wheel(120, 3);
    await expect.poll(() => track.evaluate((el) => el.scrollLeft), { message: 'pás se neposunul' }).toBeGreaterThan(50);
    await settledX(track);
    near(await settledY(page), y, 'stránka při vodorovném pohybu');
    const x = await track.evaluate((el) => el.scrollLeft);
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(150);
    expect(await settledY(page), 'kolečko nad pásem neposunulo stránku').toBeGreaterThan(y + 50);
    near(await track.evaluate((el) => el.scrollLeft), x, 'pás při svislém kolečku');
  });

  test('klávesnice: Tab dojede na každou ukázku, šipky přesouvají fokus, Enter otevře detail', async ({ page }) => {
    await open(page);
    const c = await show(page, LONG);
    const track = trackOf(c);
    const links = c.locator('.item > a');
    const count = SAMPLES[LONG].length;
    await page.keyboard.press('Shift');
    await links.first().focus();
    const y = await settledY(page);
    for (let i = 0; i < count; i++) {
      await expect(links.nth(i)).toBeFocused();
      await page.waitForTimeout(100);
      await settledX(track);
      const at = await links.nth(i).evaluate((a) => {
        const t = a.closest('[data-carousel-track]')!.getBoundingClientRect();
        const b = a.getBoundingClientRect();
        const s = getComputedStyle(a);
        return { inside: b.left >= t.left - 1 && b.right <= t.right + 1, ring: s.outlineStyle, width: parseFloat(s.outlineWidth) };
      });
      expect(at.inside, `ukázka ${i + 1} s fokusem není celá vidět`).toBe(true);
      expect(at.ring).not.toBe('none');
      expect(at.width).toBeGreaterThan(0);
      if (i < count - 1) await page.keyboard.press(i % 2 ? 'Tab' : 'ArrowRight');
    }
    // na konci šipka fokus neztratí
    await page.keyboard.press('ArrowRight');
    await expect(links.nth(count - 1)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(links.nth(count - 2)).toBeFocused();
    near(await settledY(page), y, 'stránka při šipkách');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`projects/${SAMPLES[LONG][count - 2]}/$`));
  });

  test('omezený pohyb: krok bez jízdy a bez přichytávání, nic skryté', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(HOME);
    await page.waitForLoadState('load');
    const c = await show(page, LONG);
    const track = trackOf(c);
    expect(await track.evaluate((el) => getComputedStyle(el).scrollSnapType)).toBe('none');
    const stops = await stopsOf(track);
    const x = await c.evaluate((root) => {
      root.querySelector<HTMLElement>('[data-carousel-next]')!.click();
      return root.querySelector('[data-carousel-track]')!.scrollLeft;
    });
    near(x, stops[1], 'krok');
    expect(await c.locator('.sample, img').evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity !== '1').length)).toBe(0);
  });
});

test('posun rozvržení 0 při načtení, posunu stránky i pásu', async ({ page }) => {
  await watchShifts(page);
  await freeScroll(page);
  await page.goto(HOME);
  await page.waitForLoadState('load');
  for (let i = 0; i < SAMPLES.length; i++) {
    const track = trackOf(await show(page, i));
    for (const left of await stopsOf(track)) {
      await track.evaluate((el, x) => el.scrollTo({ left: x, behavior: 'instant' }), left);
      await page.waitForTimeout(150);
    }
    // všechny obrázky se stáhly a jsou vidět
    await expect
      .poll(() => track.locator('img').evaluateAll((els) => (els as HTMLImageElement[]).filter((i) => !i.complete || !i.naturalWidth || getComputedStyle(i).opacity !== '1').map((i) => i.src)))
      .toEqual([]);
  }
  expect(await shifts(page)).toEqual([]);
});

test('obrázky se stahují, až když je pás blízko', async ({ page }) => {
  const got: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'image') got.push(r.url());
  });
  await freeScroll(page);
  await page.goto(HOME);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  const mine = () => got.filter((u) => /lilith-sculpting|cartoony/.test(u));
  expect(mine(), 'staženo hned po načtení').toEqual([]);
  await show(page, LONG);
  await expect.poll(() => new Set(mine().map((u) => u.match(/lilith|cartoony/)![0])).size).toBe(2);
});

test.describe('bez JavaScriptu', () => {
  test.use({ javaScriptEnabled: false });

  test('ukázky jsou vidět, pás se posouvá, odkazy vedou na detail', async ({ page }) => {
    await page.goto(HOME);
    const c = carousel(page, LONG);
    await c.scrollIntoViewIfNeeded();
    await expect(c.locator('[data-carousel-next]')).toBeHidden();
    const last = c.locator('.item > a').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.5 });
    expect(await trackOf(c).evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
    await expect(last.locator('.name')).toBeVisible();
    await expect(last.locator('img')).toHaveCSS('opacity', '1');
    await last.click();
    await expect(page).toHaveURL(/projects\/cartoony\/$/);
  });
});
