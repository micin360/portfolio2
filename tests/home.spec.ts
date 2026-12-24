/**
 * Vzhled úvodní stránky na telefonu (na výšku i na šířku), tabletu a počítači (SIZES):
 *   - nic nepřeteče do stran, obří nadpisy jsou celé a kreslí se správným písmem, CLS 0, konzole čistá
 *   - všechny obrazovky mají výšku displeje a navazují bez mezer; řádky obřích nadpisů se nedotýkají
 *   - práce: obsah není uříznutý, z obrázku zůstane vidět to podstatné a text ho nezakrývá, písmo má
 *     kontrast (měří se vykreslené body)
 *   - křivka: od horního okraje stránky do kontaktu, nad obsahem, neblokuje klepnutí, má barvu podle
 *     plochy, nekříží texty ani obličej, hrot je v dolní části obrazovky
 *   - klávesnice, klepnutí, omezený pohyb, „Pustit video“
 */
import { expect, test, type Page } from '@playwright/test';
import { contrast } from '../scripts/contrast.mjs';
import { emWidth } from '../src/lib/wide-font';
import { HOME_WORKS } from '../src/lib/home';
import { TWIN_HEAD } from '../src/lib/face';
import { WORK_COLORS } from '../src/lib/work-colors';
import { freeScroll } from './scroll';

const OFF = '?3d=off';
const PHONES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
];
const DESKTOPS = [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const SIZES = [...PHONES, { width: 844, height: 390 }, { width: 768, height: 1024 }, { width: 1366, height: 650 }, ...DESKTOPS];
const isPhone = (project: string) => project === 'android';
/** Telefon a tablet v projektu android, ostatní na počítači. */
const mine = (width: number, project: string) => width <= 844 === isPhone(project);

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

/** Projede stránku až dolů (líné obrázky, nabíhání, křivka) a zůstane tam. */
async function scrollDown(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.6) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 100));
    }
    scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  });
  await page.waitForTimeout(1200);
}

test.beforeEach(async ({ page }) => {
  // YouTube se nenačítá
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }),
  );
});

for (const size of SIZES) {
  test.describe(`${size.width} × ${size.height}`, () => {
    test.beforeEach(async ({ page }, info) => {
      test.skip(!mine(size.width, info.project.name), 'jiné zařízení');
      await page.setViewportSize(size);
    });

    for (const lang of ['', 'en/']) {
      test(`/${lang}: nic nepřeteče, nadpisy celé, posun rozvržení 0, konzole čistá`, async ({ page }) => {
        const errors = collectErrors(page);
        await page.addInitScript(() => {
          (window as any).__cls = [];
          new PerformanceObserver((l) => {
            for (const e of l.getEntries() as any[])
              (window as any).__cls.push([e.value, ...e.sources.map((s: any) => s.node?.className || s.node?.nodeName)].join(' '));
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await page.goto(lang + OFF);
        await page.evaluate(() => document.fonts.ready);
        await scrollDown(page);
        const got = await page.evaluate(() => {
          const W = document.documentElement.clientWidth;
          const big = [...document.querySelectorAll<HTMLElement>('.big')].filter((e) => e.getClientRects().length);
          return {
            overflow: document.documentElement.scrollWidth - W,
            count: big.length,
            cut: big.flatMap((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const b = range.getBoundingClientRect();
              const box = (el.closest('.work') ?? document.querySelector('main')!).getBoundingClientRect();
              return b.left < box.left || b.right > box.right ? [`${el.innerText}: ${b.left} až ${b.right}`] : [];
            }),
            lines: big.flatMap((el) =>
              [...el.querySelectorAll<HTMLElement>('.ln')].map((ln) => {
                // šířka samotného textu (na telefonu je .ln blok přes celou šířku nadpisu)
                const range = document.createRange();
                range.selectNodeContents(ln);
                return {
                  text: ln.innerText.trim(),
                  em: range.getBoundingClientRect().width / parseFloat(getComputedStyle(ln).fontSize),
                  stretch: getComputedStyle(ln).fontStretch,
                };
              }),
            ),
            cls: (window as any).__cls,
          };
        });
        expect(got.overflow).toBeLessThanOrEqual(0);
        expect(got.count).toBeGreaterThan(16);
        expect(got.cut).toEqual([]);
        // šířka vykreslených řádků odpovídá tabulce písma: žádný znak (háčky, čárky) z náhradního řezu
        for (const l of got.lines) {
          expect(l.stretch).toBe('151%');
          expect(l.em / emWidth(l.text), `${l.text}: jiné písmo`).toBeGreaterThan(0.95);
          expect(l.em / emWidth(l.text), `${l.text}: širší než tabulka`).toBeLessThanOrEqual(1.001);
        }
        expect(got.cls).toEqual([]);
        expect(errors).toEqual([]);
      });
    }

    for (const lang of ['', 'en/']) {
      test(`/${lang}: každá práce na celou obrazovku, bez mezer, obsah celý, podstatné z obrázku je vidět`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(lang + OFF);
        await page.evaluate(() => document.fonts.ready);
        const panels: { left: number; top: number; right: number; bottom: number }[] = [];
        for (const w of HOME_WORKS) {
          const g = await page.locator(`[data-work="${w.slug}"]`).evaluate(async (el) => {
            const img = el.querySelector('img')!;
            img.scrollIntoView({ block: 'center', behavior: 'instant' });
            await img.decode();
            const rect = (e: Element | Range) => {
              const b = e.getBoundingClientRect();
              return { left: b.left + scrollX, top: b.top + scrollY, right: b.right + scrollX, bottom: b.bottom + scrollY };
            };
            const cs = getComputedStyle(el);
            const text = el.querySelector('.work-text')!;
            const texts = [...el.querySelectorAll<HTMLElement>('h3 .ln, .say, .small, .tag, .how-btn')]
              .filter((t) => t.getClientRects().length)
              .map((t) => {
                const range = document.createRange();
                range.selectNodeContents(t);
                return { name: t.innerText.trim(), title: t.matches('.ln'), ...rect(t.matches('.tag, .how-btn') ? t : range) };
              });
            return {
              file: img.currentSrc.split('/').pop()!.replace('.webp', ''),
              natural: img.naturalWidth / img.naturalHeight,
              mask: getComputedStyle(img).maskImage,
              panel: rect(el),
              frame: rect(el.querySelector('.work-pic')!),
              image: rect(img),
              titleBottom: rect(el.querySelector('.work-title')!).bottom,
              textTop: rect(text).top + parseFloat(getComputedStyle(text).paddingTop),
              texts,
              bg: cs.backgroundColor,
              color: cs.color,
              radius: getComputedStyle(el.querySelector('.work-pic')!).borderRadius + getComputedStyle(img).borderRadius,
              W: document.documentElement.clientWidth,
              H: innerHeight,
            };
          });
          const name = `${w.slug} (${g.file})`;
          const rgb = (h: string) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
          expect(g.bg, name).toBe(rgb(WORK_COLORS[w.slug].bg));
          expect(g.color, name).toBe(rgb(WORK_COLORS[w.slug].ink));
          expect(g.radius, name).toBe('0px0px');
          // výška obrazovky, šířka celá nebo polovina
          panels.push(g.panel);
          expect(Math.abs(g.panel.bottom - g.panel.top - g.H), `${name}: výška`).toBeLessThanOrEqual(1);
          const half = w.layout === 'half' && size.width >= 768 && size.height > 480;
          expect(Math.abs(g.panel.right - g.panel.left - (half ? g.W / 2 : g.W)), `${name}: šířka`).toBeLessThanOrEqual(1);
          // podstatná část uvnitř rámečku a bez textu, obrázek dost velký
          const phoneFile = w.phone && g.file === w.phone.src.split('/').pop()!.replace('.webp', '');
          const s = (phoneFile && w.phoneFocus) || w.focus;
          const [iw, ih] = [g.image.right - g.image.left, g.image.bottom - g.image.top];
          expect(Math.abs(iw / ih / g.natural - 1), `${name}: obrázek je zdeformovaný`).toBeLessThan(0.02);
          const sub = {
            left: g.image.left + iw * s[0],
            top: g.image.top + ih * s[1],
            right: g.image.left + iw * s[2],
            bottom: g.image.top + ih * s[3],
          };
          const view = { left: Math.max(g.frame.left, g.panel.left), top: Math.max(g.frame.top, g.panel.top), right: Math.min(g.frame.right, g.panel.right), bottom: Math.min(g.frame.bottom, g.panel.bottom) };
          expect(sub.left, `${name}: uříznuté vlevo`).toBeGreaterThanOrEqual(view.left - 1);
          expect(sub.right, `${name}: uříznuté vpravo`).toBeLessThanOrEqual(view.right + 1);
          expect(sub.top, `${name}: uříznuté nahoře`).toBeGreaterThanOrEqual(view.top - 1);
          expect(sub.bottom, `${name}: uříznuté dole`).toBeLessThanOrEqual(view.bottom + 1);
          const seen = {
            w: (Math.min(g.image.right, view.right) - Math.max(g.image.left, view.left)) / (g.panel.right - g.panel.left),
            h: (Math.min(g.image.bottom, view.bottom) - Math.max(g.image.top, view.top)) / g.H,
          };
          expect(seen.w, `${name}: obrázek je moc úzký`).toBeGreaterThan(0.3);
          expect(seen.h, `${name}: obrázek je moc nízký`).toBeGreaterThan(0.25);
          const over = g.texts.filter((t) => !t.title && t.left < sub.right && t.right > sub.left && t.top < sub.bottom && t.bottom > sub.top);
          expect(over.map((t) => t.name), `${name}: text přes podstatnou část`).toEqual([]);
          // černé pruhy v souboru jsou mimo rámeček, nebo je schová maska
          if (w.cut) expect(g.mask, name).toContain('linear-gradient');
          // texty celé uvnitř plochy, název a text se nepřekrývají
          expect(g.textTop, `${name}: text leze do názvu`).toBeGreaterThanOrEqual(g.titleBottom - 1);
          for (const t of g.texts) {
            expect(t.left, `${name}: ${t.name}`).toBeGreaterThanOrEqual(g.panel.left);
            expect(t.right, `${name}: ${t.name}`).toBeLessThanOrEqual(g.panel.right);
            expect(t.bottom, `${name}: ${t.name}`).toBeLessThanOrEqual(g.panel.bottom);
            if (!t.title) expect(t.top, `${name}: ${t.name}`).toBeGreaterThanOrEqual(g.panel.top);
          }
        }
        // mezi řádky prací ani mezi polovinami není mezera a plochy sahají do krajů
        const rows = [...new Set(panels.map((p) => Math.round(p.top)))].sort((a, b) => a - b).map((top) => panels.filter((p) => Math.abs(p.top - top) < 2));
        expect(rows).toHaveLength(size.width >= 768 && size.height > 480 ? 7 : 9);
        const W = await page.evaluate(() => document.documentElement.clientWidth);
        rows.forEach((row, i) => {
          expect(Math.abs(row[0].left), 'okraj vlevo').toBeLessThanOrEqual(0.5);
          expect(Math.abs(row[row.length - 1].right - W), 'okraj vpravo').toBeLessThanOrEqual(0.5);
          if (row[1]) expect(Math.abs(row[1].left - row[0].right), 'mezera uprostřed dvojice').toBeLessThanOrEqual(0.5);
          if (i) expect(Math.abs(row[0].top - rows[i - 1][0].bottom), 'mezera mezi pracemi').toBeLessThanOrEqual(0.5);
        });
      });
    }

    test('obrazovky: výška displeje, bez mezer, nic nevykukuje, texty uvnitř', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const lang of ['', 'en/']) {
        await page.goto(lang + OFF);
        await page.evaluate(() => document.fonts.ready);
        const got = await page.evaluate(() => {
          const all = [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => {
            const b = el.getBoundingClientRect();
            const out = [...el.querySelectorAll<HTMLElement>('p, .btn, .big, .exp li')]
              .filter((t) => t.getClientRects().length && !t.matches('.visually-hidden'))
              .filter((t) => {
                const r = t.getBoundingClientRect();
                return r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1;
              })
              .map((t) => t.innerText.slice(0, 30));
            return { name: el.id || (el.querySelector('h3') as HTMLElement).innerText.replace(/\s+/g, ' '), top: b.top + scrollY, bottom: b.bottom + scrollY, out };
          });
          const main = document.querySelector('main')!.getBoundingClientRect();
          return { all, end: main.bottom + scrollY, vh: innerHeight };
        });
        expect(got.all).toHaveLength(17 + 1);
        let y = got.all[0].bottom;
        got.all.forEach((s, i) => {
          expect(s.out, `${s.name}: text mimo obrazovku`).toEqual([]);
          if (!i) return expect(s.bottom, 'úvod').toBeGreaterThanOrEqual(got.vh - 1);
          expect(s.bottom - s.top, `${s.name}: výška`).toBeGreaterThanOrEqual(got.vh - 1);
          // na běžně vysoké obrazovce se vejde všechno až na příběh na telefonu
          if (size.height >= 800 && s.name !== 'profil') expect(s.bottom - s.top, `${s.name}: vyšší než displej`).toBeLessThanOrEqual(got.vh + 1);
          if (Math.abs(s.top - got.all[i - 1].top) > 1) expect(Math.abs(s.top - y), `${s.name}: mezera`).toBeLessThanOrEqual(1);
          y = Math.max(y, s.bottom);
        });
        expect(Math.abs(got.end - y), 'mezera pod kontaktem').toBeLessThanOrEqual(1);
      }
    });

    test('úvod: text ani jméno nezakrývají oči, vejde se na první obrazovku', async ({ page }) => {
      test.skip(size.height < 700, 'úvod má nejmenší výšku');
      await page.goto(OFF);
      await page.evaluate(() => document.fonts.ready);
      const got = await page.evaluate(() => {
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const twin = box('.twin-render');
        return {
          eyes: twin.top + twin.height * 0.56,
          face: twin.left + twin.width * 0.18,
          name: box('#hero-name .big'),
          loop: box('.hero-focus'),
          hero: box('.hero').bottom,
          videoGap: document.querySelector<HTMLElement>('#ukazka')!.offsetTop - box('.hero').bottom,
        };
      });
      expect(got.name.top).toBeGreaterThan(got.eyes);
      // „Dělám …“ je buď vedle obličeje, nebo pod očima
      expect(got.loop.right <= got.face + 60 || got.loop.top > got.eyes).toBe(true);
      expect(got.name.right).toBeGreaterThan(size.width * 0.86);
      expect(Math.abs(got.videoGap)).toBeLessThanOrEqual(1);
      expect(got.hero).toBeLessThanOrEqual(size.height + 1);
    });

    test('křivka: celou stránkou až do kontaktu, barva podle plochy, neblokuje klepnutí, nekříží texty ani obličej, hladká', async ({ page }) => {
      test.setTimeout(90_000);
      await freeScroll(page);
      for (const lang of ['', 'en/']) {
        await page.goto(lang + OFF);
        await page.evaluate(() => document.fonts.ready);
        const layer = page.locator('[data-spline]');
        await expect(layer).toHaveAttribute('data-progress', /^0\.\d+$/);
        await scrollDown(page);
        await expect(layer).toHaveAttribute('data-progress', '1');
        const got = await page.evaluate(async (head) => {
          const glowOn = getComputedStyle(document.querySelector('[data-spline-end] svg:has(circle)')!).opacity;
          const main = document.querySelector('main')!.getBoundingClientRect();
          const rel = (r: DOMRect) => ({ left: r.left - main.left, right: r.right - main.left, top: r.top - main.top, bottom: r.bottom - main.top });
          const probe = document.createElement('i');
          probe.style.color = 'var(--color-primary)';
          document.body.append(probe);
          const primary = getComputedStyle(probe).color;
          probe.remove();
          const areas = [...document.querySelectorAll<HTMLElement>('.work-color')].map((w) => ({
            name: w.id || w.dataset.work || (w.querySelector('h3') as HTMLElement).innerText,
            color: getComputedStyle(w).color,
            ...rel(w.getBoundingClientRect()),
          }));
          const contact = rel(document.querySelector('#kontakt')!.getBoundingClientRect());
          const texts = [...document.querySelectorAll<HTMLElement>('main :is(p, .tag, .btn, .how-btn, .play, .step, .screen-label, .exp span, .focus-lead)')]
            .filter((el) => el.getClientRects().length && !el.closest('.visually-hidden'))
            .flatMap((el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const rects = el.matches('p, span') ? [...range.getClientRects()] : [el.getBoundingClientRect()];
              return rects.map((r) => ({ name: el.innerText.trim().slice(0, 30), ...rel(r) }));
            });
          // popisky ukázek se posouvají do strany: volný musí být celý jejich řádek
          for (const c of document.querySelectorAll('[data-carousel]')) {
            const rows = [...c.querySelectorAll('.name, .note')].filter((e) => e.getClientRects().length).map((e) => rel(e.getBoundingClientRect()));
            texts.push({ name: 'popisky ukázek', ...rel(c.getBoundingClientRect()), top: Math.min(...rows.map((r) => r.top)), bottom: Math.max(...rows.map((r) => r.bottom)) });
          }
          const twin = rel(document.querySelector('[data-twin-view]')!.getBoundingClientRect());
          const [tw, th] = [twin.right - twin.left, twin.bottom - twin.top];
          texts.push({ name: 'OBLIČEJ', left: twin.left + tw * head[0], top: twin.top + th * head[1], right: twin.left + tw * head[2], bottom: twin.top + th * head[3] });
          const [hits, wrong, colors] = [new Set<string>(), new Set<string>(), new Set<string>()];
          const line: [number, number][] = [];
          let stroke = 0;
          // úsek na hraně ploch je ve stránce víckrát, pokaždé celý
          const known = new Set<string>();
          // úseky čáry nad stránkou a v kontaktu (záře měkkého konce má v sobě kruh)
          const svgs = [...document.querySelectorAll<SVGSVGElement>('[data-spline] svg, [data-spline-end] svg:not(:has(circle))')];
          for (const svg of svgs) {
            const path = svg.querySelector('path')!;
            const box = rel(svg.getBoundingClientRect());
            const [cx, cy] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
            const area = areas.find((a) => cx > a.left && cx < a.right && cy > a.top && cy < a.bottom);
            if (svg.closest('[data-spline-end]')) {
              if (box.top < contact.top - 1 || box.bottom > contact.bottom + 1) wrong.add('měkký konec přesahuje z kontaktu');
            } else {
              const color = getComputedStyle(path).stroke;
              colors.add(color);
              if (color !== (area?.color ?? primary)) wrong.add(`${area?.name ?? 'stránka'}: barva ${color}`);
              if (box.bottom > contact.top + 1) wrong.add('horní vrstva zasahuje nad kontakt');
            }
            // úsek nesmí přesáhnout svou plochu (ostrý přechod barvy na hraně)
            const alien = areas.filter((a) => a !== area && Math.min(a.right, box.right) - Math.max(a.left, box.left) > 1 && Math.min(a.bottom, box.bottom) - Math.max(a.top, box.top) > 1);
            for (const a of alien) wrong.add(`úsek ${area?.name ?? 'stránka'} přesahuje do ${a.name}`);
            stroke = Number(path.getAttribute('stroke-width'));
            const d = path.getAttribute('d')!;
            const nums = d.match(/-?[\d.]+/g)!.map(Number);
            for (let i = 0; i < nums.length; i += 2) {
              const [x, y] = [nums[i], nums[i + 1]];
              for (const r of texts) if (x + stroke / 2 > r.left && x - stroke / 2 < r.right && y + stroke / 2 > r.top && y - stroke / 2 < r.bottom) hits.add(r.name);
            }
            if (!known.has(d)) for (let i = line.length ? 2 : 0; i < nums.length; i += 2) line.push([nums[i], nums[i + 1]]);
            known.add(d);
          }
          let hole = 0;
          for (let i = 1; i < line.length; i++) hole = Math.max(hole, Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
          // nejmenší poloměr oblouku, měřeno po 12 px
          let radius = Infinity;
          const pts = line.filter((_, i) => i % 3 === 0);
          for (let i = 1; i < pts.length - 1; i++) {
            const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
            const [u, v] = [[b[0] - a[0], b[1] - a[1]], [c[0] - b[0], c[1] - b[1]]];
            const [lu, lv] = [Math.hypot(u[0], u[1]), Math.hypot(v[0], v[1])];
            const turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
            if (turn > 0.02) radius = Math.min(radius, (lu + lv) / 2 / turn);
          }
          // co je na obrazovce navrch: bod křivky uprostřed plochy
          const over: string[] = [];
          const front: boolean[] = [];
          const hide = document.createElement('style');
          hide.textContent = '.site-header { visibility: hidden !important; }';
          document.head.append(hide);
          for (const a of areas) {
            const p = line.find(([x, y]) => x > a.left + 20 && x < a.right - 20 && y > (a.top + a.bottom) / 2 && y < a.bottom - 20);
            if (!p) continue;
            const m = () => document.querySelector('main')!.getBoundingClientRect();
            scrollTo({ top: scrollY + m().top + p[1] - innerHeight / 2, behavior: 'instant' });
            await new Promise((r) => setTimeout(r, 60));
            const at = () => document.elementFromPoint(p[0] + m().left, p[1] + m().top);
            const under = at();
            over.push(under?.closest('.work-color') ? 'ok' : `${a.name}: ${under?.tagName}.${under?.getAttribute('class')}`);
            const on = document.createElement('style');
            on.textContent = '.spline, .spline svg, .spline path { pointer-events: all !important; }';
            document.head.append(on);
            front.push(!!at()?.closest('[data-spline]'));
            on.remove();
          }
          const z = (s: string) => Number(getComputedStyle(document.querySelector(s)!).zIndex);
          const last = line[line.length - 1];
          return {
            hits: [...hits],
            wrong: [...wrong],
            colors: colors.size,
            falling: line.every((p, i) => !i || p[1] >= line[i - 1][1]),
            hole,
            start: line[0][1],
            end: [(last[0] - contact.left) / (contact.right - contact.left), (last[1] - contact.top) / (contact.bottom - contact.top)],
            title: (rel(document.querySelector('#kontakt h2')!.getBoundingClientRect()).top - contact.top) / (contact.bottom - contact.top),
            glow: document.querySelectorAll('[data-spline-end] svg:has(circle) path').length,
            glowOn,
            filters: [...document.querySelectorAll('[data-spline] *, [data-spline-end], [data-spline-end] *')].filter((e) => getComputedStyle(e).filter !== 'none' || e.tagName === 'filter').length,
            underText: z('.spline-end') < z('.contact-text'),
            radius: Math.round(radius),
            stroke,
            over: over.filter((o) => o !== 'ok'),
            checked: front.length,
            behind: front.filter((f) => !f).length,
            deco: [...document.querySelectorAll('[data-spline], [data-spline-end]')].map((e) => e.getAttribute('aria-hidden')),
          };
        }, TWIN_HEAD.render);
        expect(got.hits, 'křivka kříží text').toEqual([]);
        expect(got.wrong, 'barva neodpovídá ploše').toEqual([]);
        expect(got.colors, 'křivka mění barvu').toBeGreaterThan(5);
        expect(got.falling).toBe(true);
        expect(got.hole, 'křivka je přerušená').toBeLessThan(12);
        expect(got.start, 'začátek je za horním okrajem').toBeLessThan(0);
        expect(got.end[0]).toBeGreaterThan(0.4);
        expect(got.end[0]).toBeLessThan(0.9);
        expect(got.end[1], 'konec je v horní polovině kontaktu').toBeGreaterThan(0.17);
        expect(got.end[1]).toBeLessThan(0.5);
        // končí nad nadpisem, nebo (když nad ním není místo) v obvyklé výšce za ním
        expect(got.end[1] < got.title || Math.abs(got.end[1] - 0.36) < 0.01, `konec křivky ${got.end[1]}, nadpis ${got.title}`).toBe(true);
        expect(got.glow, 'měkký konec').toBeGreaterThan(5);
        expect(got.glowOn).toBe('1');
        expect(got.filters, 'rozostření nesmí být filter').toBe(0);
        expect(got.underText, 'měkký konec je pod textem').toBe(true);
        expect(got.radius, 'křivka má zlom').toBeGreaterThanOrEqual(Math.max(24, 3 * got.stroke));
        expect(got.over, 'křivka blokuje klepnutí').toEqual([]);
        expect(got.checked).toBeGreaterThan(8);
        expect(got.behind, 'křivka je pod obsahem').toBe(0);
        expect(got.deco).toEqual(['true', 'true']);
      }
    });

    test('hrot křivky je v dolní části obrazovky, i při rychlém posunu tam a zpět', async ({ page }) => {
      await freeScroll(page);
      await page.goto(OFF);
      await page.waitForLoadState('load');
      await expect(page.locator('[data-spline] svg').first()).toBeAttached();
      await page.waitForTimeout(2500);
      const tips = await page.evaluate(async () => {
        /** Výška hrotu na obrazovce: konec vykreslené části úseku, který je právě rozkreslený. */
        const tip = () => {
          for (const p of document.querySelectorAll<SVGPathElement>('[data-spline] svg path')) {
            const len = parseFloat(p.getAttribute('stroke-dasharray')!);
            const off = parseFloat(p.style.strokeDashoffset || String(len));
            if (off <= 0 || off >= len || p.parentElement!.style.visibility === 'hidden') continue;
            return (p.getPointAtLength(len - off).y + document.querySelector('main')!.getBoundingClientRect().top) / innerHeight;
          }
          return null;
        };
        const out = [tip()];
        const limit = document.querySelector('#kontakt')!.getBoundingClientRect().top + scrollY - innerHeight;
        const go = async (step: number, on: (y: number) => boolean) => {
          for (let y = scrollY; on(y); y += step) {
            scrollTo({ top: y, behavior: 'instant' });
            await new Promise((r) => requestAnimationFrame(r));
            await new Promise((r) => requestAnimationFrame(r));
            await new Promise((r) => setTimeout(r));
            out.push(tip());
          }
        };
        await go(innerHeight * 0.3, (y) => y < limit);
        await go(-innerHeight * 0.3, (y) => y > 100);
        return out.filter((v) => v !== null);
      });
      expect(tips.length).toBeGreaterThan(40);
      expect(Math.min(...tips), 'hrot zůstal pozadu').toBeGreaterThan(0.63);
      expect(Math.max(...tips), 'hrot utekl z obrazovky').toBeLessThan(0.87);
    });
  });
}

test('křivka zůstává pod hlavičkou a pod přehrávaným videem', async ({ page }) => {
  await freeScroll(page);
  await page.goto(OFF);
  await page.waitForLoadState('load');
  await page.locator('#ukazka .video-poster').click();
  await expect(page.locator('#ukazka iframe')).toBeVisible();
  const got = await page.evaluate(async () => {
    const z = (s: string) => Number(getComputedStyle(document.querySelector(s)!).zIndex);
    const frame = document.querySelector('#ukazka iframe')!;
    const top = frame.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top - 80, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 300));
    const on = document.createElement('style');
    on.textContent = '.spline, .spline svg, .spline path { pointer-events: all !important; }';
    document.head.append(on);
    const b = frame.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width * 0.78, b.top + b.height * 0.5);
    return { frame: hit === frame, header: z('.site-header') > z('[data-spline]') };
  });
  expect(got).toEqual({ frame: true, header: true });
});

/** Podíl bodů přímo pod textem (bez okrajů a kulatých rohů štítků), na kterých má písmo menší kontrast než `min`. Písmo se při měření schová. */
async function badPixels(page: Page, selector: string, min: number) {
  const out: { name: string; bad: number; worst: number }[] = [];
  for (const el of await page.locator(selector).all()) {
    if (!(await el.isVisible())) continue;
    const info = await el.evaluate((e) => {
      const c = getComputedStyle(e).color.match(/[\d.]+/g)!.map(Number);
      const range = document.createRange();
      range.selectNodeContents(e);
      const [t, b] = [range.getBoundingClientRect(), e.getBoundingClientRect()];
      const [x, y] = [Math.max(1, Math.ceil(t.left - b.left) + 1), Math.max(1, Math.ceil(t.top - b.top) + 1)];
      const [r, d] = [Math.min(t.right, b.right) - b.left - 2, Math.min(t.bottom, b.bottom) - b.top - 2];
      return {
        area: { x, y, w: Math.floor(r - x), h: Math.floor(d - y) }, name: (e as HTMLElement).innerText.trim().replace(/\s+/g, ' ').slice(0, 40), hex: '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') };
    });
    await el.evaluate((e) => e.setAttribute('data-measured', ''));
    const png = (await el.screenshot({ scale: 'css' })).toString('base64');
    await el.evaluate((e) => e.removeAttribute('data-measured'));
    const colors = await page.evaluate(async ({ data, area }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(area.x, area.y, area.w, area.h).data;
      const step = 4 * Math.max(1, Math.floor(d.length / 4 / 6000));
      const list: string[] = [];
      for (let i = 0; i < d.length; i += step) list.push('#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      return list;
    }, { data: png, area: info.area });
    const ratios = colors.map((c) => contrast(info.hex, c));
    out.push({ name: info.name, bad: ratios.filter((r) => r < min).length / ratios.length, worst: Math.min(...ratios) });
  }
  return out;
}

test('kontrast na barevných plochách a v úvodu (měřeno z vykreslených bodů)', async ({ page }, info) => {
  test.setTimeout(150_000);
  await page.setViewportSize(isPhone(info.project.name) ? PHONES[1] : DESKTOPS[0]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const lang of isPhone(info.project.name) ? [''] : ['', 'en/']) {
    await page.goto(lang + OFF);
    await page.evaluate(() => document.fonts.ready);
    await scrollDown(page);
    // schovat písmo a pevnou lištu, plochy pod nimi zůstanou
    await page.addStyleTag({
      content: `.site-header { visibility: hidden !important; }
        [data-measured], [data-measured] * { color: transparent !important; }`,
    });
    const problems: string[] = [];
    let measured = 0;
    for (const [selector, min] of [
      ['.work h3 .big', 3],
      ['.video-section .big, .service .big', 3],
      ['.work .say, .work .small, .work .tag, .work .how-btn', 4.5],
      ['.video-text p, .service-tools, .service .name, .service .note, .screen-label', 4.5],
      ['#hero-name .big, .focus-lead, .focus-window', 3],
    ] as const) {
      for (const r of await badPixels(page, selector, min)) {
        measured++;
        if (r.bad > 0.01) problems.push(`${lang || 'cs'} ${r.name}: ${(r.bad * 100).toFixed(1)} % bodů pod ${min} : 1, nejhorší ${r.worst.toFixed(2)}`);
      }
    }
    expect(measured).toBeGreaterThan(60);
    expect(problems, problems.join('\n')).toEqual([]);
  }
});

test('celá plocha práce je odkaz, po klepnutí nic nezůstane zvýrazněné', async ({ page }) => {
  await page.goto(OFF);
  await page.waitForLoadState('load');
  const work = page.locator('[data-work="metahuman-marvelous-substance"]');
  const pic = work.locator('.work-pic');
  await pic.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true }));
  await pic.click({ force: true });
  // plocha práce sahá do krajů okna: myš musí odjet nad jinou část stránky
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.mouse.move(2, 2);
  await page.waitForTimeout(500);
  const left = await work.evaluate((w) => ({
    layer: getComputedStyle(w.querySelector('.how-btn')!, '::before').opacity,
    ring: getComputedStyle(w.querySelector('.how-btn')!).outlineStyle,
  }));
  expect(left).toEqual({ layer: '0', ring: 'none' });
  await pic.click({ force: true });
  await expect(page).toHaveURL(/projects\/metahuman-marvelous-substance\/$/);
});

test('klávesnice: ovladače v pořadí, na práci jeden, vždy vidět a s obrysem', async ({ page }, info) => {
  test.skip(isPhone(info.project.name), 'jen počítač');
  test.setTimeout(150_000);
  await page.setViewportSize(DESKTOPS[0]);
  await page.goto(OFF);
  await page.waitForLoadState('load');
  const seen: string[] = [];
  for (let i = 0; i < 110; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el || el === document.body) return null;
      const ring = (e: Element) => getComputedStyle(e).outlineStyle !== 'none';
      return {
        name: el.getAttribute('aria-label') ?? el.innerText.trim().replace(/\s+/g, ' '),
        ring: ring(el) || [...el.querySelectorAll('.how-btn, .play')].some(ring),
      };
    });
    if (!at) break;
    expect(at.ring, at.name).toBe(true);
    // stránka se k ovladači plynule doposune
    await expect(page.locator(':focus'), at.name).toBeInViewport({ timeout: 3000 });
    seen.push(at.name);
    if (at.name === 'Zdrojový kód') break;
  }
  const works = ['Kosmetické lahvičky', 'Muž s kuší', 'OP-1', '911', 'Kočka z paprsků', 'Muž s pochodní', 'Digitální dvojník', 'Proudy látky', 'Les v ranní mlze'];
  const order = [
    'Přeskočit na obsah', 'Martin Luskač – na úvod', 'Práce', 'Kontakt', 'Jazyk – angličtina (English)', 'Prohlédnout práce', 'Pustit video',
    ...works.map((w) => `Jak vznikla práce: ${w}`),
    'Další projekty', 'Jak vzniká EZDraft', 'LINES', 'm.luskac.95@gmail.com', 'Stáhnout CV', 'Všechny práce', 'Zdrojový kód',
  ];
  const found = order.map((n) => seen.indexOf(n));
  expect(found, seen.join(' | ')).not.toContain(-1);
  expect(found).toEqual([...found].sort((a, b) => a - b));
  expect(seen.filter((n) => n.startsWith('Jak vznikla práce'))).toHaveLength(works.length);
});

test('„Pustit video“ dojede k videu a spustí ho', async ({ page }) => {
  await page.goto(OFF);
  await page.waitForLoadState('load');
  await expect(page.locator('#ukazka iframe')).toHaveCount(0);
  await page.getByRole('link', { name: 'Pustit video', exact: true }).click();
  await expect(page.locator('#ukazka iframe')).toBeInViewport({ timeout: 8000 });
});

test('omezený pohyb: nic skryté ani posunuté, lišta stojí, křivka není', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(OFF);
  await page.waitForLoadState('load');
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const got = await page.evaluate(() => ({
    hidden: [...document.querySelectorAll<HTMLElement>('[data-reveal], .work img')].filter(
      (el) => el.getClientRects().length && (getComputedStyle(el).opacity !== '1' || getComputedStyle(el).transform !== 'none'),
    ).length,
    head: Math.round(document.querySelector('.site-header')!.getBoundingClientRect().top),
    curve: document.querySelector<HTMLElement>('[data-spline]')!.hidden,
    scale: getComputedStyle(document.querySelector('[data-reel]')!).scale,
  }));
  expect(got).toEqual({ hidden: 0, head: 0, curve: true, scale: 'none' });
});
