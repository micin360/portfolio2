/**
 * Přichytávání úvodní stránky (docs/animace.md, „Přichytávání“):
 *   - prstem (nativní scroll-snap) i kolečkem (src/scripts/work-snap.ts), tam i zpět: jeden pohyb = další
 *     obrazovka ([data-stop]), nic se nepřeskočí a posun nikde neuvízne;
 *   - co je vyšší než okno, jde dočíst; setrvačnost touchpadu nepřeskočí víc obrazovek;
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
/** Všechny obrazovky: začátek a poloha, ve které je vidět jejich konec (u vyšších než okno níž). */
const screensOf = (page: Page) =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-stop]')].map((el) => {
      const b = el.getBoundingClientRect();
      const top = el.id === 'uvod' ? 0 : Math.round(b.top + scrollY);
      return { name: el.id || (el.querySelector('h3') as HTMLElement).innerText.replace(/\s+/g, ' '), top, end: Math.max(top, Math.round(b.bottom + scrollY - innerHeight)) };
    });
    return all.filter((s, i) => s.top !== all[i - 1]?.top);
  });
type Screen = Awaited<ReturnType<typeof screensOf>>[number];
/** Projede stránku až na `to`; vrátí místa, kde se posun zastavil. */
async function walk(move: () => Promise<number>, from: number, to: number) {
  const seen: number[] = [];
  let y = from;
  for (let i = 0; i < 80 && Math.abs(y - to) > 2; i++) {
    const next = await move();
    expect(Math.sign(next - y), `posun uvízl na ${y}`).toBe(Math.sign(to - from));
    seen.push((y = next));
  }
  near(y, to, 'konec cesty');
  return seen;
}
/** Zastavit se smí jen na obrazovce, nebo uvnitř té, která je vyšší než okno. */
function expectOnScreens(seen: number[], screens: Screen[]) {
  const lost = seen.filter((y) => !screens.some((s) => y >= s.top - 1.5 && y <= s.end + 1.5));
  expect(lost, 'zastavení mezi obrazovkami').toEqual([]);
}
const bottom = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const jump = async (page: Page, y: number) => {
  await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
  return settledY(page);
};
/** Příběh → kontakt i s patičkou → dál už nic → příběh → kontakt; jeden pohyb = jeden krok. */
async function storyAndContact(page: Page, down: () => Promise<number>, up: () => Promise<number>) {
  const [story, contact] = (await screensOf(page)).slice(-2);
  expect(contact.name).toBe('kontakt');
  expect(contact.end - contact.top, 'kontakt s patičkou je vyšší než okno').toBeLessThanOrEqual(1);
  near(await bottom(page), contact.top, 'pod kontaktem ještě něco je');
  for (const round of [1, 2]) {
    await jump(page, story.end);
    near(await down(), contact.top, `${round}. dolů z příběhu`);
    const seen = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const inside = [...document.querySelectorAll<HTMLElement>('#kontakt :is(h2, p, .btn), #paticka :is(a, p)')].filter((e) => {
        const b = e.getBoundingClientRect();
        return e.getClientRects().length && (b.top < -1 || b.bottom > innerHeight + 1 || b.left < -1 || b.right > innerWidth + 1);
      });
      return { gap: box('#paticka').top - box('#spoluprace').bottom, outside: inside.map((e) => e.innerText.slice(0, 30)) };
    });
    expect(seen.outside, 'v kontaktu není všechno vidět').toEqual([]);
    expect(seen.gap, 'patička leží přes text kontaktu').toBeGreaterThanOrEqual(0);
    near(await down(), contact.top, `${round}. dolů z kontaktu: patička neodskočí`);
    const y = await up();
    // příběh vyšší než okno se čte od konce
    expect(y, `${round}. nahoru z patičky`).toBeGreaterThanOrEqual(story.top - 1.5);
    expect(y, `${round}. nahoru z patičky`).toBeLessThanOrEqual(story.end + 1.5);
  }
}
const near = (got: number, want: number, why: string) => expect(Math.abs(got - want), `${why}: ${got} místo ${want}`).toBeLessThanOrEqual(1.5);

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
});

test.describe('myš', () => {
  test.beforeEach(({}, info) => test.skip(phone(info.project.name), 'jen počítač'));

  const open = async (page: Page, lang = '') => {
    await page.goto(lang + HOME);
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
    test(`${size.width} × ${size.height}: jeden pohyb kolečkem = další obrazovka, celá stránka dolů i nahoru`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize(size);
      await open(page);
      const screens = await screensOf(page);
      // úvod, video, 7 řádků prací, agenti, 4 oblasti, příběh, kontakt s patičkou
      expect(screens).toHaveLength(16);
      const end = await bottom(page);
      const down = await walk(() => wheel(page, 120), 0, end);
      expectOnScreens(down, screens);
      for (const s of screens.slice(1)) expect(down.some((y) => Math.abs(y - s.top) <= 1.5), `dolů: ${s.name} se přeskočila`).toBe(true);
      const up = await walk(() => wheel(page, -120), end, 0);
      expectOnScreens(up, screens);
      for (const s of screens.slice(0, -1)) expect(up.some((y) => Math.abs(y - s.end) <= 1.5 || Math.abs(y - s.top) <= 1.5), `nahoru: ${s.name} se přeskočila`).toBe(true);
      // obrazovka, která není vyšší než okno, je jediný krok
      const plain = screens.filter((s) => s.end - s.top < 8).length;
      const tall = screens.length - plain;
      expect(plain, 'většina obrazovek se vejde celá').toBeGreaterThan(12);
      if (!tall) expect([down.length, up.length]).toEqual([15, 15]);
    });
  }

  for (const lang of ['', 'en/'])
    test(`příběh, kontakt a patička kolečkem tam a zpět (${lang || 'cs'})`, async ({ page }) => {
      test.setTimeout(90_000);
      for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 650 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size);
        await open(page, lang);
        await storyAndContact(page, () => wheel(page, 120), () => wheel(page, -120));
      }
    });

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
    for (const id of ['dovednosti', 'prace', 'kontakt', 'profil']) {
      await page.locator(`.site-header a[href="#${id}"]`).evaluate((a: HTMLElement) => a.click());
      await expect.poll(() => page.evaluate((s) => Math.abs(Math.round(document.getElementById(s)!.getBoundingClientRect().top)), id), { message: `kotva #${id}`, timeout: 5000 }).toBeLessThanOrEqual(1);
    }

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
    test(`${size.width} × ${size.height}: jeden švih = další obrazovka, celá stránka dolů i nahoru, vyšší jdou dočíst`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize(size);
      const cdp = await page.context().newCDPSession(page);
      await touchMedia(cdp);
      await page.goto(HOME);
      await page.waitForLoadState('load');
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('y mandatory');
      expect(await page.evaluate(() => '__lenis' in window), 'na dotyku nemá běžet Lenis').toBe(false);
      const screens = await screensOf(page);
      expect(screens).toHaveLength(18);
      const flick = async (part: number) => {
        await swipe(page, cdp, size.height * part);
        return settledY(page);
      };
      const end = await bottom(page);
      const down = await walk(() => flick(0.45), 0, end);
      expectOnScreens(down, screens);
      for (const s of screens.slice(1)) expect(down.some((y) => Math.abs(y - s.top) <= 1.5), `dolů: ${s.name} se přeskočila`).toBe(true);
      const up = await walk(() => flick(-0.45), end, 0);
      expectOnScreens(up, screens);
      for (const s of screens.slice(0, -1)) expect(up.some((y) => y >= s.top - 1.5 && y <= s.end + 1.5), `nahoru: ${s.name} se přeskočila`).toBe(true);
      // uvnitř vyšší obrazovky zůstane stránka tam, kde ji prst nechal
      const tall = screens.find((s) => s.name !== 'uvod' && s.end - s.top > 40);
      if (tall) {
        await jump(page, tall.top);
        const part = Math.round((tall.end - tall.top) / 2);
        await swipe(page, cdp, part, true);
        const y = await settledY(page);
        expect(y, `čtení po kouscích: ${tall.name}`).toBeGreaterThan(tall.top);
        expect(y).toBeLessThanOrEqual(tall.end + 1.5);
      }
    });
  }

  for (const lang of ['', 'en/'])
    test(`příběh, kontakt a patička prstem tam a zpět (${lang || 'cs'})`, async ({ page }) => {
      test.setTimeout(90_000);
      const cdp = await page.context().newCDPSession(page);
      await touchMedia(cdp);
      for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 768, height: 1024 }]) {
        await page.setViewportSize(size);
        await page.goto(lang + HOME);
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);
        const flick = async (part: number) => {
          await swipe(page, cdp, size.height * part);
          return settledY(page);
        };
        await storyAndContact(page, () => flick(0.45), () => flick(-0.45));
      }
    });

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
          return !e.matches('.screen-label, .screen-label *'); // leží na první obrazovce sekce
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
    near(await page.evaluate(() => document.querySelector('#profil')!.getBoundingClientRect().top), 0, 'kotva #profil');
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
