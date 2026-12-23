/**
 * Vyměňující se zaměření v úvodu („Dělám …“ / „I make …“), pravidlo 16 v docs/animace.md:
 *   - pořadí slov, vždy nejvýš jedno čitelné, na konci stojí plný titul, průchod do 5 s;
 *   - jen transform a opacity, doby a křivky z tokenů, začátek až po nástupu jména;
 *   - pevná výška, CLS 0, telefon 360 px bez přetečení, přepnutí jazyka uprostřed;
 *   - nový průchod po návratu do úvodu; bez JS a s omezeným pohybem rovnou titul.
 * Průběh se čte přesně: animace se zastaví a nastaví se jim čas (nezávisí na rychlosti stroje).
 */
import { test, expect, type Page } from '@playwright/test';
import { site } from '../src/site.config';

const TITLE = { cs: '3D, motion a grafika pro značky a hry', en: '3D, motion and graphics for brands and games' };
const WORDS = {
  cs: ['produktové rendery', 'postavy do her', 'reklamní animace', 'herní světy', 'grafiku pro značky'],
  en: ['product renders', 'game characters', 'ad animations', 'game worlds', 'brand graphics'],
};
const BOX = '[data-focus-run]';

/** Zastaví průchod a vrátí časování všech jeho animací. */
const freeze = (page: Page) =>
  page.locator(BOX).evaluate((box) => {
    const anims = box.getAnimations({ subtree: true });
    anims.forEach((a) => a.pause());
    return anims.map((a) => {
      const eff = a.effect as KeyframeEffect;
      const t = eff.getComputedTiming();
      const frames = eff.getKeyframes();
      return {
        delay: Number(t.delay),
        duration: Number(t.duration),
        end: Number(t.endTime),
        iterations: t.iterations,
        easing: [String(t.easing), ...frames.map((k) => String(k.easing))],
        props: [...new Set(frames.flatMap((k) => Object.keys(k)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)),
      };
    });
  });

/** Stav v čase t (ms od načtení stránky). */
const at = (page: Page, t: number) =>
  page.locator(BOX).evaluate((box, time) => {
    box.getAnimations({ subtree: true }).forEach((a) => (a.currentTime = time));
    const mask = box.querySelector('.focus-window')!.getBoundingClientRect();
    const outer = box.getBoundingClientRect();
    /** viditelný podíl výšky prvku uvnitř masky × neprůhlednost */
    const seen = (el: Element, m: DOMRect) => {
      const r = el.getBoundingClientRect();
      const part = Math.max(0, Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top)) / r.height;
      return part * Number(getComputedStyle(el).opacity);
    };
    const row = box.querySelector('.focus-row')!;
    const rowSeen = seen(row, outer);
    const words = [...box.querySelectorAll<HTMLElement>('.focus-word')].map((w) => ({
      text: w.innerText.trim(),
      seen: seen(w, mask) * rowSeen,
      right: w.getBoundingClientRect().left + w.scrollWidth,
    }));
    const lead = box.querySelector('.focus-lead')!.getBoundingClientRect();
    return {
      words: words.filter((w) => w.seen > 0.6).map((w) => w.text),
      title: seen(box.querySelector('#hero-title')!, outer),
      height: outer.height,
      right: Math.max(lead.right, mask.right, ...words.map((w) => w.right)) - outer.right,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  }, t);

const ms = (page: Page, name: string) =>
  page.evaluate((n) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return /[^m]s$/.test(v) ? parseFloat(v) * 1000 : parseFloat(v);
  }, name);

test.describe('zaměření v úvodu', () => {
  test('seznam v nastavení odpovídá zadání', () => {
    expect(site.focus.map((f) => f.cs)).toEqual(WORDS.cs);
    expect(site.focus.map((f) => f.en)).toEqual(WORDS.en);
  });

  for (const lang of ['cs', 'en'] as const) {
    for (const width of [0, 360]) {
      test(`${lang}${width ? ` ${width} px` : ''}: pořadí slov, konec na plném titulu do 5 s, pevná výška, bez přetečení`, async ({ page }) => {
        if (width) await page.setViewportSize({ width, height: 740 });
        await page.goto(lang === 'cs' ? '' : 'en/');
        const anims = await freeze(page);
        expect(anims.length).toBeGreaterThan(0);
        const start = Math.min(...anims.map((a) => a.delay));
        const end = Math.max(...anims.map((a) => a.end));
        expect(end - start, 'průchod trvá déle než 5 s').toBeLessThanOrEqual(5000);
        expect(start, 'začíná dřív, než doběhne jméno').toBeGreaterThanOrEqual((await ms(page, '--motion-hero')) + (await ms(page, '--stagger')) - 1);

        // jen transform a opacity, jednou, doba a křivky z tokenů
        const enter = await ms(page, '--motion-enter');
        const nums = (e: string) => (e.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(',');
        const eases = await page.evaluate(() =>
          ['--ease-enter', '--ease-standard'].map((n) => getComputedStyle(document.documentElement).getPropertyValue(n)),
        );
        for (const a of anims) {
          expect(a.props.filter((p) => p !== 'transform' && p !== 'opacity')).toEqual([]);
          expect(a.iterations).toBe(1);
          expect(Math.abs(a.duration - enter)).toBeLessThan(1);
          expect(a.easing.some((e) => eases.map(nums).includes(nums(e))), a.easing.join('|')).toBe(true);
        }

        const order: string[] = [];
        const heights = new Set<number>();
        for (let t = start; t <= end + 40; t += 40) {
          const s = await at(page, t);
          heights.add(Math.round(s.height));
          expect(s.words.length, `v čase ${t} je čitelných víc slov najednou`).toBeLessThanOrEqual(1);
          if (s.words.length) expect(s.title, 'titul se kryje se slovy').toBeLessThan(0.5);
          if (s.words[0] && s.words[0] !== order[order.length - 1]) order.push(s.words[0]);
          expect(s.right, 'slovo přetéká místo').toBeLessThanOrEqual(0.5);
          expect(s.overflowX, 'vodorovný posuvník').toBeLessThanOrEqual(0);
        }
        expect(order).toEqual(WORDS[lang]);
        const last = await at(page, end);
        expect(last.title, 'na konci nestojí celý titul').toBeCloseTo(1, 2);
        expect(last.words).toEqual([]);
        await expect(page.locator('#hero-title')).toHaveText(TITLE[lang], { useInnerText: true });

        // výška je stejná po celou dobu i v druhém jazyce
        await page.locator('[data-lang-switch]').click();
        await expect(page.locator('html')).toHaveAttribute('lang', lang === 'cs' ? 'en' : 'cs');
        heights.add(Math.round((await at(page, start + 1000)).height));
        heights.add(Math.round((await at(page, end)).height));
        expect([...heights], 'místo mění výšku').toHaveLength(1);
      });
    }
  }

  test('barvy: slovo modré, „Dělám“ bílé; slova jsou skrytá čtečkám', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('.focus-window')).toHaveCSS('color', 'rgb(0, 154, 255)');
    await expect(page.locator('.focus-lead')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(page.locator('.focus-row')).toHaveAttribute('aria-hidden', 'true');
    const size = await page.locator(BOX).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(size, 'velký text (AA 3:1)').toBeGreaterThanOrEqual(24);
  });

  test('přepnutí jazyka uprostřed: stejné místo průchodu, druhý jazyk, konec na titulu', async ({ page }) => {
    await page.goto('');
    await freeze(page);
    const start = (await ms(page, '--motion-hero')) + (await ms(page, '--stagger'));
    const step = await ms(page, '--focus-step');
    const t = start + step * 1.8;
    expect((await at(page, t)).words).toEqual([WORDS.cs[1]]);
    await page.locator('[data-lang-switch]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const times = await page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).map((a) => Number(a.currentTime)));
    expect(times.every((x) => Math.abs(x - t) < 1), 'přepnutí jazyka průchod restartovalo').toBe(true);
    expect((await at(page, t)).words).toEqual([WORDS.en[1]]);
    await page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).forEach((a) => a.play()));
    await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1', { timeout: 10_000 });
    await expect(page.locator('#hero-title')).toHaveText(TITLE.en, { useInnerText: true });
  });

  test('živý průchod: CLS 0, titul zůstane stát; po návratu do úvodu se přehraje znovu', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('');
    const box = page.locator(BOX);
    const running = () => box.evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
    expect(await running()).toBeGreaterThan(0);
    await expect.poll(running, { timeout: 15_000 }).toBe(0);
    await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1');
    await page.waitForTimeout(1200);
    expect(await running(), 'průchod se opakuje ve smyčce').toBe(0);

    const scrollTo = (y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await scrollTo(3000);
    await expect(box).toHaveClass(/is-idle/);
    await scrollTo(0);
    await expect(box).not.toHaveClass(/is-idle/);
    expect(await running(), 'po návratu se průchod nepřehrál').toBeGreaterThan(0);
    await expect.poll(running, { timeout: 15_000 }).toBe(0);
    await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1');
    expect(await page.evaluate(() => (window as any).__cls), 'posun rozvržení').toBe(0);
  });

  const still = async (page: Page) => {
    await expect(page.locator('.focus-row')).toBeHidden();
    await expect(page.locator('#hero-title')).toHaveText(TITLE.cs, { useInnerText: true });
    await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1');
    await expect(page.locator('#hero-title')).toHaveCSS('transform', 'none');
  };

  test('s omezeným pohybem rovnou plný titul', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await still(page);
    expect(await page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).length)).toBe(0);
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('rovnou plný titul', async ({ page }) => {
      await page.goto('');
      await still(page);
    });
  });
});
