/**
 * Přichytávání na práce (docs/animace.md, „Přichytávání na práce“):
 *   - prstem (nativní scroll-snap) i kolečkem (src/scripts/work-snap.ts): jeden pohyb = přesně další práce;
 *   - setrvačnost touchpadu nepřeskočí víc prací; dlouhé sekce jdou dočíst, posun nikde neuvízne;
 *   - kotvy, klávesnice a Zpět fungují, s omezeným pohybem se nic nepřichytává.
 */
import { expect, test, type Page } from '@playwright/test';
import { settledY, swipe, touchMedia } from './scroll';

const HOME = '?3d=off';
const phone = (name: string) => name === 'android';

/** Polohy prací v dokumentu (dvojice vedle sebe je jedna zastávka). */
const stopsOf = (page: Page) =>
  page.evaluate(() => {
    const tops = [...document.querySelectorAll('.work')].map((w) => Math.round(w.getBoundingClientRect().top + scrollY));
    return [...new Set(tops)].sort((a, b) => a - b);
  });
const bottom = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const jump = async (page: Page, y: number) => {
  await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
  return settledY(page);
};
const near = (got: number, want: number, why: string) => expect(Math.abs(got - want), `${why}: ${got} místo ${want}`).toBeLessThanOrEqual(1.5);

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
});

test.describe('myš', () => {
  test.beforeEach(({}, info) => test.skip(phone(info.project.name), 'jen počítač'));

  const open = async (page: Page) => {
    await page.goto(HOME);
    await page.waitForLoadState('load');
    await page.waitForFunction(() => '__lenis' in window);
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2, vp.height / 2);
  };
  const wheel = async (page: Page, delta: number) => {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(150);
    return settledY(page);
  };

  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 650 }]) {
    test(`${size.width} × ${size.height}: jeden pohyb kolečkem = další práce, dolů i nahoru, zbytek volně`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(size);
      await open(page);
      const stops = await stopsOf(page);
      expect(stops).toHaveLength(7);
      // od začátku stránky až na první práci
      let y = 0;
      for (let i = 0; i < 30 && y < stops[0] - 2; i++) {
        const next = await wheel(page, 120);
        expect(next, 'posun uvízl před pracemi').toBeGreaterThan(y);
        y = next;
      }
      near(y, stops[0], 'první práce');
      for (const s of stops.slice(1)) near(await wheel(page, 120), s, 'další práce');
      // za poslední prací se čte volně až na konec stránky
      const end = await bottom(page);
      y = stops[stops.length - 1];
      for (let i = 0; i < 80 && y < end - 2; i++) {
        const next = await wheel(page, 240);
        expect(next, 'posun uvízl za pracemi').toBeGreaterThan(y);
        expect(next - y, 'zbytek stránky se nemá přeskakovat').toBeLessThan(300);
        y = next;
      }
      near(y, end, 'konec stránky');
      // zpátky: chytí se poslední práce a pak po jedné
      await jump(page, stops[stops.length - 1] + size.height * 0.9);
      for (let i = 0; i < 12 && y !== stops[stops.length - 1]; i++) y = Math.round(await wheel(page, -120));
      near(y, stops[stops.length - 1], 'poslední práce zdola');
      for (const s of stops.slice(0, -1).reverse()) near(await wheel(page, -120), s, 'předchozí práce');
      expect(await wheel(page, -120), 'z první práce nahoru volně').toBeLessThan(stops[0] - 60);
    });
  }

  test('setrvačnost touchpadu posune jen o jednu práci, nový pohyb hned o další', async ({ page }) => {
    await open(page);
    const stops = await stopsOf(page);
    await jump(page, stops[1]);
    // události přímo ve stránce po 16 ms: skutečné rozestupy touchpadu, nezávislé na vytížení stroje
    const fling = async () => {
      await page.evaluate(async () => {
        const target = document.elementFromPoint(innerWidth / 2, innerHeight / 2)!;
        for (let i = 0; i < 90; i++) {
          const deltaY = i < 5 ? 10 + i * 14 : 66 * 0.95 ** (i - 4);
          target.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
          await new Promise((r) => setTimeout(r, 16));
        }
      });
      return settledY(page);
    };
    near(await fling(), stops[2], 'první švih');
    await page.waitForTimeout(300);
    near(await fling(), stops[3], 'druhý švih');
  });

  test('klávesnice, kotva a Zpět fungují, z místa mezi pracemi dojede kolečko na nejbližší další', async ({ page }) => {
    await open(page);
    const stops = await stopsOf(page);
    await page.keyboard.press('End');
    near(await settledY(page), await bottom(page), 'End');
    await page.keyboard.press('Home');
    near(await settledY(page), 0, 'Home');
    await page.locator('.site-header a[href="#dovednosti"]').click();
    await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('#dovednosti')!.getBoundingClientRect().top)), { timeout: 5000 }).toBeLessThan(120);
    expect(await page.evaluate(() => document.querySelector('#dovednosti')!.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-2);

    const between = Math.round((stops[2] + stops[3]) / 2);
    near(await jump(page, between), between, 'nativní posun se nepřichytává');
    near(await wheel(page, 120), stops[3], 'další práce');

    await page.locator('.work .how').nth(4).evaluate((a: HTMLElement) => a.click());
    await page.waitForURL('**/projects/**');
    await page.goBack();
    await page.waitForLoadState('load');
    await expect.poll(() => page.evaluate(() => scrollY), { message: 'Zpět nevrátilo polohu' }).toBeGreaterThan(stops[3] - 3);
    near(await settledY(page), stops[3], 'Zpět');
  });

  test('omezený pohyb: kolečko posouvá obyčejně', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(HOME);
    await page.waitForLoadState('load');
    const stops = await stopsOf(page);
    await page.mouse.move(400, 400);
    await jump(page, stops[1]);
    near(await wheel(page, 120), stops[1] + 120, 'obyčejný posun');
  });
});

test.describe('dotyk', () => {
  test.beforeEach(({}, info) => test.skip(!phone(info.project.name), 'jen telefon'));

  for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    test(`${size.width} × ${size.height}: jeden švih = další práce, zbytek stránky jde dočíst`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(size);
      const cdp = await page.context().newCDPSession(page);
      await touchMedia(cdp);
      await page.goto(HOME);
      await page.waitForLoadState('load');
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('y mandatory');
      expect(await page.evaluate(() => '__lenis' in window), 'na dotyku nemá běžet Lenis').toBe(false);
      const stops = await stopsOf(page);
      expect(stops).toHaveLength(9);
      const flick = async (part: number) => {
        await swipe(page, cdp, size.height * part);
        return settledY(page);
      };
      // od začátku stránky na první práci
      let y = 0;
      for (let i = 0; i < 12 && y < stops[0] - 2; i++) {
        const next = await flick(0.45);
        expect(next, 'posun uvízl před pracemi').toBeGreaterThan(y);
        y = next;
      }
      near(y, stops[0], 'první práce');
      for (const s of stops.slice(1)) near(await flick(0.45), s, 'další práce');
      // první zastávka za pracemi ukáže odkaz na další projekty
      y = await flick(0.45);
      await expect(page.locator('.works-all .btn')).toBeInViewport({ ratio: 1 });
      // uvnitř dlouhých sekcí zůstane stránka tam, kde ji prst nechal
      const part = Math.round(size.height * 0.4);
      for (let i = 0; i < 2; i++) {
        await swipe(page, cdp, part, true);
        const next = await settledY(page);
        expect(next - y, 'čtení po kouscích').toBeGreaterThan(part * 0.6);
        expect(next - y, 'čtení po kouscích').toBeLessThan(part * 1.4);
        y = next;
      }
      const end = await bottom(page);
      for (let i = 0; i < 60 && y < end - 2; i++) {
        const next = await flick(0.5);
        expect(next, 'posun uvízl za pracemi').toBeGreaterThan(y);
        y = next;
      }
      near(y, end, 'konec stránky');
      // zpátky na poslední práci a o jednu výš
      await jump(page, stops[8]);
      near(await flick(-0.45), stops[7], 'předchozí práce');
    });
  }

  test('každý kus úvodní stránky leží v ploše, na které se dá zastavit', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await touchMedia(cdp);
    await page.goto(HOME);
    await page.waitForLoadState('load');
    const loose = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main :is(h1, h2, h3, p, a, li), footer :is(p, a)')]
        .filter((e) => e.getClientRects().length && !e.classList.contains('visually-hidden'))
        .filter((e) => {
          for (let n: Element | null = e; n; n = n.parentElement) if (getComputedStyle(n).scrollSnapAlign !== 'none') return false;
          return !e.matches('.works-all, .works-all *'); // patří k zastávce .rest (scroll-margin)
        })
        .map((e) => e.innerText.slice(0, 30)),
    );
    expect(loose).toEqual([]);
  });

  test('kotva, Zpět a omezený pohyb', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await touchMedia(cdp);
    await page.goto(HOME);
    await page.waitForLoadState('load');
    const stops = await stopsOf(page);
    await page.locator('.site-header a[href="#profil"]').click();
    await settledY(page);
    await expect(page.locator('#story-title')).toBeInViewport();
    near(await jump(page, stops[4]), stops[4], 'skok na práci');
    await page.locator('.work .how').nth(4).evaluate((a: HTMLElement) => a.click());
    await page.waitForURL('**/projects/**');
    await page.goBack();
    await page.waitForLoadState('load');
    await expect.poll(() => page.evaluate(() => Math.round(scrollY)), { message: 'Zpět nevrátilo polohu' }).toBeGreaterThan(stops[4] - 3);
    near(await settledY(page), stops[4], 'Zpět');
  });

  test('s omezeným pohybem se nic nepřichytává', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(HOME);
    await page.waitForLoadState('load');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('none');
    const stops = await stopsOf(page);
    near(await jump(page, stops[2] + 200), stops[2] + 200, 'volný posun');
  });
});
