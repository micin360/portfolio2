/**
 * Smyčka „Dělám …“ / „I make …“ v úvodu, pravidlo 16 v docs/animace.md:
 *   - slova jdou stále dokola (po posledním první), stojí HOLD_MS a mění se MOVE_MS;
 *   - jen transform a opacity, křivka z tokenů, nikdy dvě čitelná slova najednou;
 *   - místo má pevnou velikost, nic se neořízne (ani na 360 px), CLS 0;
 *   - stojí mimo obrazovku, ve skryté kartě, pod myší, při fokusu z klávesnice a po stisku tlačítka;
 *   - bez JS a s omezeným pohybem stojí první slovo; čtečky mají celý výčet a změny se nehlásí.
 * Čas skriptu řídí page.clock (nezávisí na rychlosti stroje); přechody se zastaví a čtou v daném čase.
 */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { site } from '../src/site.config';

const WORDS = {
  cs: ['produktové rendery', 'postavy do her', 'reklamní animace', 'herní světy', 'grafiku pro značky'],
  en: ['product renders', 'game characters', 'ad animations', 'game worlds', 'brand graphics'],
};
const SENTENCE = {
  cs: 'Dělám produktové rendery, postavy do her, reklamní animace, herní světy a grafiku pro značky.',
  en: 'I make product renders, game characters, ad animations, game worlds and brand graphics.',
};
const TITLE = { cs: '3D, motion a grafika pro značky a hry', en: '3D, motion and graphics for brands and games' };
const BOX = '[data-focus-run]';
const TOGGLE = '[data-focus-toggle]';

/** Časy z pojmenovaných konstant ve skriptu. */
const script = readFileSync('src/scripts/focus-run.ts', 'utf8');
const constant = (name: string) => Number(script.match(new RegExp(`^const ${name} = (\\d+);`, 'm'))?.[1]);
const HOLD = constant('HOLD_MS');
const MOVE = constant('MOVE_MS');

const loop = (page: Page, state: 'running' | 'held') => expect(page.locator(BOX)).toHaveAttribute('data-loop', state);

/** Slovo, které stojí (nebo přijíždí), a jestli jiné právě odjíždí. */
const now = (page: Page) =>
  page.locator(BOX).evaluate((b) => ({
    word: b.querySelector<HTMLElement>('[data-state="in"]')!.innerText.trim(),
    count: b.querySelectorAll('[data-state="in"]').length,
    leaving: b.querySelectorAll('[data-state="out"]').length,
  }));

/** Otevře stránku s řízeným časem; smyčka běží a čas stojí. */
async function open(page: Page, path = '') {
  await page.clock.install({ time: 0 });
  await page.goto(path);
  await page.waitForLoadState('load');
  await loop(page, 'running');
  await page.clock.pauseAt(60_000);
}

/** Posune čas po krocích těsně za začátek další výměny. */
async function toNextChange(page: Page) {
  const { word } = await now(page);
  for (let t = 0; t <= HOLD + MOVE + 200; t += 50) {
    await page.clock.runFor(50);
    if ((await now(page)).word !== word) return;
  }
  throw new Error('slovo se nevyměnilo');
}

/** Smyčka stojí: za dva celé kroky se slovo nezmění. */
async function expectStill(page: Page, why: string) {
  await loop(page, 'held');
  await page.clock.runFor(MOVE + 100);
  const { word } = await now(page);
  await page.clock.runFor(2 * (HOLD + MOVE));
  expect(await now(page), why).toEqual({ word, count: 1, leaving: 0 });
}

test.describe('smyčka „Dělám …“ v úvodu', () => {
  test('slova a časy odpovídají zadání', () => {
    expect(site.focus.map((f) => f.cs)).toEqual(WORDS.cs);
    expect(site.focus.map((f) => f.en)).toEqual(WORDS.en);
    expect(HOLD).toBe(2400);
    expect(MOVE).toBe(900);
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain(`\`HOLD_MS\` = ${HOLD}`);
    expect(readme).toContain(`\`MOVE_MS\` = ${MOVE}`);
  });

  for (const lang of ['cs', 'en'] as const) {
    test(`${lang}: starý řádek v úvodu není, celý výčet je pro čtečky, <title> zůstal`, async ({ page }) => {
      await page.goto(lang === 'cs' ? '' : 'en/');
      expect(await page.locator('#uvod').innerText()).not.toContain(TITLE[lang]);
      await expect(page).toHaveTitle(`Martin Luskač – ${TITLE[lang]}`);
      await expect(page.locator('[data-focus-text]')).toHaveText(SENTENCE[lang], { useInnerText: true });
      await expect(page.locator('.focus-lead')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator('.focus-window')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator('#uvod [aria-live], #uvod [role="status"], #uvod [role="alert"]')).toHaveCount(0);
      await expect(page.locator('.focus-window')).toHaveCSS('color', 'rgb(0, 154, 255)');
      const size = await page.locator(BOX).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      expect(size, 'velký text (AA 3:1)').toBeGreaterThanOrEqual(24);
    });

    test(`${lang}: pořadí dokola, slovo stojí ${HOLD} ms a výměna trvá ${MOVE} ms`, async ({ page }) => {
      await open(page, lang === 'cs' ? '' : 'en/');
      await toNextChange(page);
      const first = WORDS[lang].indexOf((await now(page)).word);
      // dva celé průchody: po posledním slově znovu první
      for (let k = 1; k <= WORDS[lang].length * 2; k++) {
        // krok hledání je 50 ms, proto rezerva
        await page.clock.runFor(MOVE - 100);
        expect((await now(page)).leaving, 'výměna skončila moc brzy').toBe(1);
        await page.clock.runFor(100);
        expect((await now(page)).leaving, 'výměna trvá moc dlouho').toBe(0);
        await page.clock.runFor(HOLD - 100);
        const held = await now(page);
        expect(held.word, 'slovo nestálo celou dobu').toBe(WORDS[lang][(first + k - 1) % WORDS[lang].length]);
        await page.clock.runFor(100);
        const next = await now(page);
        expect(next.word).toBe(WORDS[lang][(first + k) % WORDS[lang].length]);
        expect(next.count).toBe(1);
      }
    });

    for (const width of [0, 360, 320]) {
      test(`${lang}${width ? ` ${width} px` : ''}: plynulá výměna, pevné místo, nic se neořízne`, async ({ page }) => {
        if (width) await page.setViewportSize({ width, height: 740 });
        await open(page, lang === 'cs' ? '' : 'en/');
        // přechody se zastaví hned na začátku, čas se jim pak nastavuje ručně
        await page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).forEach((a) => a.finish()));
        await page.locator(BOX).evaluate((b) =>
          b.addEventListener('transitionrun', (e) => (e.target as Element).getAnimations().forEach((a) => a.pause())),
        );
        // čas skriptu je řízený, přechody běží ve skutečném: další výměna až po konci té předchozí
        const settled = () =>
          expect
            .poll(() => page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition).length))
            .toBe(0);
        const sizes = new Set<string>();
        const seen: string[] = [];
        for (let k = 0; k < WORDS[lang].length; k++) {
          await settled();
          await toNextChange(page);
          seen.push((await now(page)).word);
          const running = () => page.locator(BOX).evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a.playState === 'paused').length);
          await expect.poll(running).toBe(4); // dvě slova × transform a opacity
          const s = await page.locator(BOX).evaluate((b, move) => {
            const anims = b.getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition) as CSSTransition[];
            const mask = b.querySelector('.focus-window')!;
            const [inn, out] = ['in', 'out'].map((n) => b.querySelector<HTMLElement>(`[data-state="${n}"]`)!);
            const frames = [];
            for (let i = 0; i <= 30; i++) {
              anims.forEach((a) => (a.currentTime = (move * Math.min(i, 29.99)) / 30));
              const m = mask.getBoundingClientRect();
              const box = b.getBoundingClientRect();
              const part = (el: Element) => {
                const r = el.getBoundingClientRect();
                return Math.max(0, Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top)) / r.height;
              };
              frames.push({
                inn: part(inn),
                out: part(out),
                // příjezd zespodu, odjezd nahoru
                inTop: inn.getBoundingClientRect().top - m.top,
                outTop: out.getBoundingClientRect().top - m.top,
                size: [box.width, box.height, m.width, m.height].map((v) => v.toFixed(1)).join('×'),
              });
            }
            const words = [...b.querySelectorAll<HTMLElement>('.focus-word')];
            const frame = document.querySelector('.hero-frame')!.getBoundingClientRect();
            const toggle = b.querySelector('[data-focus-toggle]')!.getBoundingClientRect();
            const box = b.getBoundingClientRect();
            const result = {
              frames,
              props: [...new Set(anims.map((a) => a.transitionProperty))].sort(),
              durations: [...new Set(anims.map((a) => Number(a.effect!.getComputedTiming().duration)))],
              easings: [...new Set(anims.map((a) => String((a.effect as KeyframeEffect).getTiming().easing)))],
              cut: words.filter((w) => w.scrollWidth > mask.clientWidth + 0.5 || w.scrollHeight > mask.clientHeight + 1).map((w) => w.innerText),
              right: frame.right - Math.max(box.right, toggle.right),
              toggleSize: Math.min(toggle.width, toggle.height),
              overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            };
            anims.forEach((a) => a.finish());
            return result;
          }, MOVE);

          expect(s.props).toEqual(['opacity', 'transform']);
          expect(s.durations).toEqual([MOVE]);
          const nums = (e: string) => (e.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(',');
          const ease = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ease-standard'));
          expect(s.easings.map(nums)).toEqual([nums(ease)]);
          for (const f of s.frames) {
            expect(f.inn + f.out, 'slova se překrývají').toBeLessThanOrEqual(1.02);
            expect(f.inTop).toBeGreaterThanOrEqual(-0.5);
            expect(f.outTop).toBeLessThanOrEqual(0.5);
            sizes.add(f.size);
          }
          expect(s.frames[0].out, 'odjezd začíná skokem').toBeCloseTo(1, 1);
          expect(s.frames[30].inn, 'příjezd nekončí na místě').toBeCloseTo(1, 1);
          expect(s.cut, 'oříznuté slovo').toEqual([]);
          expect(s.right, 'řádek přetéká rám').toBeGreaterThanOrEqual(12);
          expect(s.toggleSize).toBeGreaterThanOrEqual(43.5);
          expect(s.overflowX, 'vodorovný posuvník').toBeLessThanOrEqual(0);
        }
        expect([...seen].sort()).toEqual([...WORDS[lang]].sort());
        expect([...sizes], 'místo mění velikost').toHaveLength(1);
      });
    }
  }

  test('CLS 0 během střídání', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await open(page);
    for (let k = 0; k < 3; k++) {
      await toNextChange(page);
      await page.waitForTimeout(MOVE + 100); // přechod v prohlížeči běží ve skutečném čase
    }
    expect(await page.evaluate(() => (window as any).__cls)).toBe(0);
  });

  test('stojí mimo obrazovku a ve skryté kartě, pak pokračuje', async ({ page }) => {
    await open(page);
    const scrollTo = (y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await scrollTo(3000);
    await expectStill(page, 'střídá se mimo obrazovku');
    await scrollTo(0);
    await loop(page, 'running');
    await toNextChange(page);

    const hide = (hidden: boolean) =>
      page.evaluate((v) => {
        Object.defineProperty(document, 'hidden', { value: v, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await hide(true);
    await expectStill(page, 'střídá se ve skryté kartě');
    await hide(false);
    await loop(page, 'running');
    await toNextChange(page);
  });

  test('stojí pod myší; tlačítko pozastaví a pustí i pod myší', async ({ page }, info) => {
    test.skip(info.project.name === 'android', 'jen myš');
    await open(page);
    await page.locator('.focus-window').hover();
    await expectStill(page, 'střídá se pod myší');
    await page.mouse.move(2, 2);
    await loop(page, 'running');
    await toNextChange(page);

    await page.locator(TOGGLE).click();
    await expect(page.locator(TOGGLE)).toHaveAccessibleName('Pustit střídání slov');
    await page.mouse.move(2, 2);
    await expectStill(page, 'střídá se po pozastavení');
    await page.locator(TOGGLE).click();
    await expect(page.locator(TOGGLE)).toHaveAccessibleName('Pozastavit střídání slov');
    await loop(page, 'running');
    await toNextChange(page);
  });

  test('klávesnice: fokus smyčku zastaví, Enter pozastaví a znovu pustí', async ({ page }) => {
    await open(page, 'en/');
    await page.keyboard.press('Shift');
    await page.locator(TOGGLE).focus();
    await expectStill(page, 'střídá se při fokusu');
    await page.keyboard.press('Enter');
    await expect(page.locator(TOGGLE)).toHaveAccessibleName('Play the changing words');
    await page.keyboard.press('Enter');
    await expect(page.locator(TOGGLE)).toHaveAccessibleName('Pause the changing words');
    await loop(page, 'running');
    await toNextChange(page);
    await page.locator(TOGGLE).blur();
    await page.locator(TOGGLE).focus();
    await loop(page, 'held');
    await page.locator(TOGGLE).blur();
    await loop(page, 'running');
  });

  test('klepnutí na telefonu pozastaví a pustí, slovo nezůstane „pod myší“', async ({ page }, info) => {
    test.skip(info.project.name !== 'android', 'jen telefon');
    await open(page);
    await page.locator(TOGGLE).tap();
    await expectStill(page, 'střídá se po pozastavení');
    await page.locator(TOGGLE).tap();
    await loop(page, 'running');
    await toNextChange(page);
  });

  test('přepnutí jazyka uprostřed výměny: totéž slovo v druhém jazyce, smyčka jede dál', async ({ page }) => {
    await open(page);
    await toNextChange(page);
    const i = WORDS.cs.indexOf((await now(page)).word);
    await page.locator('[data-lang-switch]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect((await now(page)).word).toBe(WORDS.en[i]);
    await expect(page.locator('[data-focus-text]')).toHaveText(SENTENCE.en, { useInnerText: true });
    await page.mouse.move(2, 2);
    await loop(page, 'running');
    await toNextChange(page);
    expect((await now(page)).word).toBe(WORDS.en[(i + 1) % WORDS.en.length]);
  });

  const expectFirstWord = async (page: Page) => {
    const first = page.locator('.focus-word').first();
    await expect(first).toHaveText(WORDS.cs[0], { useInnerText: true });
    await expect(first).toHaveCSS('opacity', '1');
    await expect(first).toHaveCSS('transform', 'none');
    await expect(page.locator('.focus-lead')).toHaveText('Dělám', { useInnerText: true });
    await expect(page.locator(TOGGLE)).toBeHidden();
    await expect(page.locator('[data-focus-text]')).toHaveText(SENTENCE.cs, { useInnerText: true });
  };

  test('s omezeným pohybem stojí první slovo, i když se zapne za běhu', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: 0 });
    await page.goto('');
    await loop(page, 'held');
    await page.clock.runFor(3 * (HOLD + MOVE));
    await expectFirstWord(page);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await loop(page, 'running');
    await toNextChange(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await loop(page, 'held');
    await expectFirstWord(page);
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('stojí první slovo', async ({ page }) => {
      await page.goto('');
      await expectFirstWord(page);
    });
  });
});
