/**
 * Simulace nabíhání prvků: úvodní stránka se projede od začátku do konce po malých
 * krocích jako prstem (telefon: dotyková gesta přes CDP) nebo kolečkem myši (desktop,
 * plynulý posun Lenis) se 4× zpomaleným procesorem. Kontroluje se:
 *   - každý nabíhající prvek doběhne do konečného stavu (plná neprůhlednost, bez posunu),
 *     i po rychlém projetí;
 *   - animuje se jen opacity a transform, doby a křivky odpovídají tokenům (tokens.css);
 *   - prvky, které vjedou spolu, začínají po sobě (odstup --stagger, nejvýš 4 kroky),
 *     a animace začne dřív, než je prvek celý na obrazovce;
 *   - dlouhé úlohy (longtask) a nejdelší mezera mezi snímky během posunu (strop s rezervou
 *     na pomalý stroj bez GPU; hodnoty jdou do souhrnu běhu v GitHub Actions);
 *   - žádný posun rozvržení při posouvání (CLS 0);
 *   - s prefers-reduced-motion je všechno vidět hned, bez pohybu.
 * Čísla z CI jsou relativní (stroj bez GPU), ne důkaz plynulosti na telefonu.
 * Pravidla a tokeny: docs/animace.md.
 */
import { test, expect, type Page, type CDPSession, type TestInfo } from '@playwright/test';
import { appendFileSync } from 'node:fs';

/** Stropy při 4× zpomaleném CPU v CI (s rezervou; cílem je hlídat trend a velké regrese). */
const CAPS = { longestTaskMs: 450, longestFrameGapMs: 700 };
const CPU_SLOWDOWN = 4;

const isMobile = (info: TestInfo) => info.project.name === 'android';

interface AnimRec {
  prop: string;
  dur: number;
  delay: number;
  easing: string[];
}
interface RevealRec {
  i: number;
  batch: string;
  t: number;
  top: number;
  bottom: number;
  height: number;
  vh: number;
  sim: boolean;
  anims: AnimRec[];
}
interface Sim {
  on: boolean;
  longtasks: number[];
  gaps: number[];
  shifts: number;
  reveals: RevealRec[];
  hiddenSeen: string[];
}

/** Měření v prohlížeči – nainstaluje se před skripty stránky. */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __sim: Sim };
    const sim: Sim = { on: false, longtasks: [], gaps: [], shifts: 0, reveals: [], hiddenSeen: [] };
    w.__sim = sim;
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (sim.on) sim.longtasks.push(e.duration);
      }).observe({ type: 'longtask' });
    } catch {
      /* longtask není k dispozici */
    }
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) sim.shifts += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
    let prev = 0;
    const loop = (t: number) => {
      if (sim.on && prev) sim.gaps.push(t - prev);
      prev = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    document.addEventListener('DOMContentLoaded', () => {
      const els = [...document.querySelectorAll<HTMLElement>('[data-reveal], .words')];
      const seen = new WeakSet<Element>();
      const mo = new MutationObserver((muts) => {
        for (const m of muts) {
          const el = m.target as HTMLElement;
          if (!el.classList.contains('is-in') || seen.has(el)) continue;
          seen.add(el);
          const r = el.getBoundingClientRect();
          const rec: RevealRec = {
            i: els.indexOf(el),
            batch: el.dataset.revealBatch ?? '',
            t: performance.now(),
            top: r.top,
            bottom: r.bottom,
            height: r.height,
            vh: innerHeight,
            sim: sim.on,
            anims: [],
          };
          sim.reveals.push(rec);
          requestAnimationFrame(() => {
            rec.anims = el.getAnimations().map((a) => {
              const eff = a.effect as KeyframeEffect;
              const timing = eff.getTiming();
              const anyA = a as unknown as { transitionProperty?: string; animationName?: string };
              return {
                prop: anyA.transitionProperty ?? anyA.animationName ?? '?',
                dur: Number(eff.getComputedTiming().duration),
                delay: Number(timing.delay ?? 0),
                easing: [String(timing.easing ?? ''), ...eff.getKeyframes().map((k) => String(k.easing ?? ''))],
              };
            });
          });
        }
      });
      els.forEach((el) => mo.observe(el, { attributes: true, attributeFilter: ['class'] }));
    });
  });
}

/** Tokeny pohybu z :root (tokens.css). */
async function tokens(page: Page) {
  return page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const v = (n: string) => cs.getPropertyValue(n).trim();
    // Chrome může dobu vrátit jako „0.3s“ i „300ms“
    const ms = (n: string) => (/[^m]s$/.test(v(n)) ? parseFloat(v(n)) * 1000 : parseFloat(v(n)));
    return {
      durations: ['--motion-small', '--motion-enter', '--motion-enter-lg'].map(ms),
      easeStandard: v('--ease-standard'),
      stagger: ms('--stagger'),
      revealScale: parseFloat(v('--reveal-scale')),
    };
  });
}

const atBottom = (page: Page) =>
  page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2);

/** Telefon: tah prstem nahoru (obsah jede nahoru = posun dolů). */
async function swipe(cdp: CDPSession, x: number, y: number, distance: number) {
  const point = (py: number) => [{ x: Math.round(x), y: Math.round(py), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(y) });
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y - (distance * i) / steps) });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Projede stránku od začátku do konce po malých krocích (prst / kolečko). */
async function travel(page: Page, cdp: CDPSession, mobile: boolean, onStep?: () => Promise<void>) {
  const vp = page.viewportSize()!;
  if (!mobile) await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 400 && !(await atBottom(page)); i++) {
    if (mobile) {
      await swipe(cdp, vp.width / 2, vp.height * 0.75, vp.height * 0.4);
      await page.waitForTimeout(220);
    } else {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(70);
    }
    if (onStep) await onStep();
  }
  await page.waitForTimeout(800);
}

async function open(page: Page, info: TestInfo, reduced: boolean) {
  await instrument(page);
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  // YouTube a jiné vnější adresy se nenačítají
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  const cdp = await page.context().newCDPSession(page);
  if (isMobile(info)) {
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'hover', value: 'none' },
        { name: 'pointer', value: 'coarse' },
      ],
    });
  }
  await page.goto('');
  await page.waitForLoadState('load');
  // první 3D místo (úvod) se připojuje po načtení v klidu – měří se až posun
  await expect(page.locator('[data-model-slot="hero"]')).toHaveAttribute('data-slot-state', /.+/, { timeout: 30_000 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  return cdp;
}

/** Konečný stav všech nabíhajících prvků (viditelného jazyka). */
const finalState = () =>
  [...document.querySelectorAll<HTMLElement>('[data-reveal], .words, .words .w')]
    .filter((e) => e.getClientRects().length)
    .map((e) => {
      const cs = getComputedStyle(e);
      return { name: e.className.split(' ')[0] || e.tagName, opacity: cs.opacity, transform: cs.transform };
    })
    .filter((s) => s.opacity !== '1' || (s.transform !== 'none' && s.transform !== 'matrix(1, 0, 0, 1, 0, 0)'));

function summary(info: TestInfo, row: string) {
  console.log(row);
  info.annotations.push({ type: 'simulace', description: row });
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, row + '\n');
}

const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))];
};

test.describe('simulace nabíhání prvků (průchod stránkou, 4× pomalejší CPU)', () => {
  test.setTimeout(180_000);

  test('pomalý průchod: konečný stav, jen opacity/transform podle tokenů, odstupňování, dlouhé úlohy, CLS 0', async ({ page }, info) => {
    const mobile = isMobile(info);
    const cdp = await open(page, info, false);
    const tok = await tokens(page);
    expect(tok.durations.every((d) => d > 0) && tok.stagger > 0 && tok.easeStandard, 'chybí tokeny pohybu').toBeTruthy();
    // síla efektů: o 15 % výraznější než v PR #5 (odstup 60 → 69 ms, usazení náhledu 1,06 → 1,069)
    expect(tok.stagger).toBeCloseTo(69, 0);
    expect(tok.revealScale).toBeCloseTo(1.069, 3);

    await page.evaluate(() => ((window as unknown as { __sim: Sim }).__sim.on = true));
    // nic nesmí přetéct do stran (větší dráhy/měřítka nesmí vyrobit vodorovný posuvník)
    let overflowX = 0;
    await travel(page, cdp, mobile, async () => {
      const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      overflowX = Math.max(overflowX, o);
    });
    expect(overflowX, 'stránka přetéká do stran (vodorovný posuvník)').toBeLessThanOrEqual(0);
    await page.evaluate(() => ((window as unknown as { __sim: Sim }).__sim.on = false));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForTimeout(1500);

    const sim = await page.evaluate(() => (window as unknown as { __sim: Sim }).__sim);
    const recs = sim.reveals.filter((r) => r.sim);

    // 1) všechno doběhlo do konečného stavu
    expect(await page.evaluate(finalState), 'prvek nedoběhl do konečného stavu').toEqual([]);
    expect(recs.length, 'při průchodu nic nenabíhalo').toBeGreaterThan(3);

    // 2) jen opacity a transform, doby a křivky podle tokenů
    const anims = recs.flatMap((r) => r.anims);
    expect(anims.length, 'nezachycené animace').toBeGreaterThan(0);
    const badProp = anims.filter((a) => a.prop !== 'opacity' && a.prop !== 'transform').map((a) => a.prop);
    expect(badProp, 'animuje se něco jiného než opacity/transform').toEqual([]);
    const badDur = anims.filter((a) => !tok.durations.some((d) => Math.abs(d - a.dur) < 1)).map((a) => `${a.prop} ${a.dur}ms`);
    expect(badDur, `doba mimo tokeny ${tok.durations.join('/')} ms`).toEqual([]);
    // porovnání čísel (build zapíše „cubic-bezier(.2,0,0,1)“, prohlížeč „cubic-bezier(0.2, 0, 0, 1)“)
    const nums = (e: string) => (e.match(/-?\d*\.?\d+/g) ?? []).map(Number).join(',');
    const badEase = anims
      .filter((a) => !a.easing.some((e) => e.startsWith('cubic-bezier') && nums(e) === nums(tok.easeStandard)))
      .map((a) => `${a.prop} ${a.easing.join('|')}`);
    expect(badEase, `křivka není --ease-standard (${tok.easeStandard})`).toEqual([]);

    // 3) pořadí: prvky, které vjedou spolu, jdou po sobě (odstup --stagger, nejvýš 4 kroky)
    const entering = recs.filter((r) => r.top >= 0);
    // skupina = jedna dávka odhalení (data-reveal-batch ze src/scripts/motion.ts)
    const groups: RevealRec[][] = [];
    for (const r of entering) {
      const g = groups[groups.length - 1];
      if (g && r.batch && r.batch === g[0].batch) g.push(r);
      else groups.push([r]);
    }
    const delayOf = (r: RevealRec) => Math.max(0, ...r.anims.map((a) => a.delay));
    const badOrder: string[] = [];
    for (const g of groups) {
      g.forEach((r, k) => {
        const want = Math.min(k, 4) * tok.stagger;
        if (Math.abs(delayOf(r) - want) > 1) badOrder.push(`skupina ${g.length}: #${k} zpoždění ${delayOf(r)} ms, čekáno ${want} ms`);
      });
    }
    expect(badOrder, 'odstupňování neodpovídá tokenu').toEqual([]);
    const maxGroup = Math.max(1, ...groups.map((g) => g.length));

    // animace začíná dřív, než je prvek celý na obrazovce (ne až uprostřed)
    const late = entering.filter((r) => r.top < r.vh * 0.6).map((r) => `#${r.i} top ${Math.round(r.top)}/${r.vh}`);
    expect(late, 'animace začala až uprostřed obrazovky').toEqual([]);
    const tall = entering.filter((r) => r.height > r.vh * 0.15);
    const tallLate = tall.filter((r) => r.bottom <= r.vh).map((r) => `#${r.i}`);
    expect(tallLate, 'velký prvek byl při startu animace už celý vidět').toEqual([]);
    const fullyVisible = entering.filter((r) => r.bottom <= r.vh).length;

    // 4) dlouhé úlohy a mezery mezi snímky
    const longest = Math.max(0, ...sim.longtasks);
    const gapMax = Math.max(0, ...sim.gaps);
    const gapP95 = pct(sim.gaps, 0.95);
    summary(
      info,
      `| simulace ${info.project.name} | CPU ${CPU_SLOWDOWN}× | snímků ${sim.gaps.length} | mezera p95 ${gapP95.toFixed(0)} ms, max ${gapMax.toFixed(0)} ms | ` +
        `dlouhé úlohy ${sim.longtasks.length}× (nejdelší ${longest.toFixed(0)} ms) | nabíhání ${recs.length}, největší skupina ${maxGroup}, ` +
        `celé vidět při startu ${fullyVisible}/${entering.length} | CLS ${sim.shifts.toFixed(4)} |`,
    );
    expect(longest, 'dlouhá úloha během posunu').toBeLessThanOrEqual(CAPS.longestTaskMs);
    expect(gapMax, 'dlouhá mezera mezi snímky během posunu').toBeLessThanOrEqual(CAPS.longestFrameGapMs);

    // 5) žádný posun rozvržení
    expect(sim.shifts, 'posun rozvržení při posouvání').toBe(0);
  });

  test('rychlé projetí: nic nezůstane skryté ani rozpohybované', async ({ page }, info) => {
    await open(page, info, false);
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 2);
      for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    await page.waitForTimeout(2500);
    const notIn = await page.evaluate(() =>
      [...document.querySelectorAll('[data-reveal], .words')].filter((e) => e.getClientRects().length && !e.classList.contains('is-in')).length,
    );
    expect(notIn, 'po rychlém projetí zůstalo něco skryté').toBe(0);
    expect(await page.evaluate(finalState), 'prvek nedoběhl do konečného stavu').toEqual([]);
  });

  test('s prefers-reduced-motion je všechno vidět hned, bez pohybu', async ({ page }, info) => {
    const mobile = isMobile(info);
    const cdp = await open(page, info, true);
    expect(await page.evaluate(() => document.documentElement.classList.contains('motion'))).toBe(false);
    const problems: string[] = [];
    await travel(page, cdp, mobile, async () => {
      const p = await page.evaluate(() => {
        const out: string[] = [];
        for (const e of document.querySelectorAll<HTMLElement>('[data-reveal], .words, .words .w, [data-reel], [data-marquee]')) {
          if (!e.getClientRects().length) continue;
          const cs = getComputedStyle(e);
          if (cs.opacity !== '1') out.push(`${e.className}: opacity ${cs.opacity}`);
          if (cs.transform !== 'none' || (cs.scale !== 'none' && cs.scale !== '1') || cs.translate !== 'none') {
            out.push(`${e.className}: transform ${cs.transform} scale ${cs.scale} translate ${cs.translate}`);
          }
          if (e.getAnimations().some((a) => a.playState === 'running')) out.push(`${e.className}: běží animace`);
        }
        return out;
      });
      problems.push(...p);
    });
    expect([...new Set(problems)], 's omezeným pohybem se něco skrývá nebo hýbe').toEqual([]);
  });
});
