/**
 * Řízení AI agentů: blok na úvodní stránce, stránka /ezdraft/ (cs i en), patička a mapa webu.
 * Hlídá i tvrzení, která na webu být nesmí (EZDraft není vydaný ani open source, plán není hotová věc).
 */
import { test, expect, type Page } from '@playwright/test';

const BASE = '/portfolio2/';
const REPO = 'https://github.com/micin360/EZDraft';
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('úvod: blok za pracemi s odkazem na EZDraft, v obou jazycích', async ({ page }) => {
  for (const [l, title, noAi] of [
    ['', 'Řídím i provoz AI agentů', 'Všechny 3D práce na tomhle webu jsou bez AI.'],
    ['en/', 'I direct AI agents, too', 'All the 3D work on this website is made without AI.'],
  ] as const) {
    await page.goto(l);
    const block = page.locator('#prace + .rest > #agenti:first-child');
    await expect(block.locator('h2')).toHaveText(title, { useInnerText: true });
    await expect(block).toContainText(noAi);
    await expect(block.locator('a')).toHaveAttribute('href', `${BASE}${l}ezdraft/`);
    // potvrzená věta patří jen na stránku o EZDraftu
    await expect(page.locator('main')).not.toContainText(/nepíšu ani nečtu|write or read the code/);
    await expect(page.locator('footer')).toContainText(l ? 'AI agents program it.' : 'programují ho AI agenti.');
    await expect(page.locator(`footer a[href="https://github.com/micin360/portfolio2"]`)).toHaveCount(1);
  }
});

test('stránka: úvod, stav, plán oddělený od hotového, případy a odkazy', async ({ page }) => {
  for (const [l, intro, status, plan, tools] of [
    ['', 'Kód nepíšu ani nečtu, programují ho AI agenti.', 'zatím nevydaný', 'zatím není hotové', 'Nástroje na větvené příběhy už existují.'],
    ['en/', 'I don’t write or read the code, AI agents program it.', 'not released yet', 'not finished yet', 'Tools for branching stories already exist.'],
  ] as const) {
    await page.goto(`${l}ezdraft/`);
    const a = page.locator('main article:visible');
    await expect(a).toHaveCount(1);
    await expect(a.locator('h1')).toHaveText('EZDraft');
    expect((await a.locator('.intro').innerText()).replace(/'/g, '’')).toContain(intro);
    await expect(a.locator('[data-status]')).toContainText(status);
    await expect(a.locator('[data-plan] .tag')).toContainText(plan);
    await expect(a.locator('[data-plan] li')).toHaveCount(3);
    await expect(a.locator('[data-plan]')).toContainText(tools);
    await expect(a.locator('[data-stops] > li')).toHaveCount(4);
    await expect(a.locator('[data-stops] a')).toHaveCount(2);
    for (const url of [REPO, `${REPO}/issues/295`, `${REPO}/pull/437`]) await expect(a.locator(`a[href="${url}"]`)).toHaveCount(1);
  }
  // přepnutí jazyka na místě
  await page.goto('ezdraft/');
  await page.waitForLoadState('load');
  await page.locator('[data-lang-switch]').click();
  await expect(page.locator('main h2:visible').first()).toHaveText('Why I am making it');
  expect(new URL(page.url()).pathname).toBe(`${BASE}en/ezdraft/`);
});

test('co se o EZDraftu tvrdit nesmí', async ({ request }) => {
  const banned = [/open.?source/i, /jako jediný|the only (editor|app|tool)/i, /nikde jinde|nowhere else/i, /programátor|programmer/i, /\d+\s*(commit|pull request)/i, /„|“/];
  for (const path of ['ezdraft/', 'en/ezdraft/']) {
    const html = await (await request.get(path)).text();
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    expect(main.length).toBeGreaterThan(2000);
    for (const re of banned) expect(main, `${path}: ${re}`).not.toMatch(re);
  }
});

test('kolejiště: textový postup pro čtečky, čitelné od 360 px, bez animace; místo pro ukázku 16 : 9', async ({ page }) => {
  const start = page.viewportSize()!;
  for (const l of ['', 'en/']) {
    await page.setViewportSize(start);
    await page.goto(`${l}ezdraft/`);
    for (const width of [360, 412, 768, 960, 1024, 1366, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(100);
      const g = await page.evaluate(() => {
        const visible = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length);
        const track = visible('[data-track]')[0];
        const items = [...track.children] as HTMLElement[];
        const box = (e: Element) => e.getBoundingClientRect();
        const stops = items.map((i) => box(i.querySelector('.stop')!));
        const clipped = [...track.querySelectorAll<HTMLElement>('h3, p')].filter((e) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          const b = r.getBoundingClientRect();
          return b.left < 0 || b.right > innerWidth || parseFloat(getComputedStyle(e).fontSize) < 14;
        }).length;
        // odbočka nesmí vést přes text a musí začínat u 4. a končit u 2. zastávky
        const [s2, s3, s4] = [2, 3, 4].map((n) => box(track.querySelector(`.siding--${n}`)!));
        const text = [...track.querySelectorAll('h3, p')].map((e) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          return r.getBoundingClientRect();
        });
        const hits = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const label = visible('.siding .back')[0];
        const horizontal = Math.abs(stops[0].top - stops[4].top) < 1;
        const near = (r: DOMRect, s: DOMRect) => r.left <= s.right + 2 && r.right >= s.left - 2 && r.top <= s.bottom + 2 && r.bottom >= s.top - 2;
        const joined = horizontal
          ? Math.abs(s2.right - s3.left) < 1.5 && Math.abs(s3.right - s4.left) < 1.5
          : Math.abs(s2.bottom - s3.top) < 1.5 && Math.abs(s3.bottom - s4.top) < 1.5;
        const demo = box(visible('[data-demo]')[0]);
        return {
          clipped,
          horizontal,
          joined,
          ends: near(s2, stops[1]) && near(s4, stops[3]),
          crossed: [s2, s3, s4].some((s) => text.some((t) => hits(s, t))),
          label: label ? { over: label.scrollWidth - label.clientWidth, top: box(label).top - box(track).top, height: box(label).height } : null,
          ratio: demo.width / demo.height,
          animated: document.getAnimations().filter((a) => (a.effect as KeyframeEffect)?.target?.closest?.('main')).length,
        };
      });
      const name = `/${l}ezdraft/ ${width} px`;
      expect(g.clipped, `${name}: uříznutý nebo malý text`).toBe(0);
      expect(g.horizontal, name).toBe(width >= 960);
      expect(g.joined, `${name}: přerušená odbočka`).toBe(true);
      expect(g.ends, `${name}: odbočka nenavazuje na zastávky`).toBe(true);
      expect(g.crossed, `${name}: odbočka vede přes text`).toBe(false);
      if (width >= 960) {
        expect(g.label!.over, `${name}: popisek odbočky se nevejde`).toBeLessThanOrEqual(0);
        expect(g.label!.top, `${name}: popisek odbočky přečnívá nad schéma`).toBeGreaterThanOrEqual(-1);
      }
      expect(g.ratio, name).toBeCloseTo(16 / 9, 1);
      expect(g.animated, `${name}: animace v obsahu`).toBe(0);
      expect(await overflow(page), `${name}: vodorovný posuvník`).toBeLessThanOrEqual(0);
    }
    const track = page.locator('[data-track]:visible');
    await expect(track.getByRole('listitem')).toHaveCount(5);
    await expect(track.getByRole('heading', { level: 3 })).toHaveCount(5);
    await expect(track.getByRole('listitem').nth(3)).toContainText(l ? 'goes back to the agents' : 'vrací se změna k agentům');
    await expect(page.locator('[data-demo]:visible')).toHaveText(l ? 'A preview of the app is being prepared' : 'Ukázka aplikace se připravuje');
  }
});

test('mapa webu: veřejné stránky v obou jazycích, bez zkušeben', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'stačí jednou');
  const xml = await (await request.get('sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const p of ['', 'en/', 'ezdraft/', 'en/ezdraft/', 'projects/', 'en/lab/']) expect(locs).toContain(`https://micin360.github.io${BASE}${p}`);
  expect(new Set(locs).size).toBe(locs.length);
  for (const u of locs) {
    expect(u).not.toMatch(/\/lab\/.+|\/cv\//);
    expect((await request.get(new URL(u).pathname)).status(), u).toBe(200);
  }
  expect(await (await request.get('ezdraft/')).text()).toContain(`rel="sitemap"`);
});
