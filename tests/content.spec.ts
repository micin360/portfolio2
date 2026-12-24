/**
 * Obsah webu:
 *   - 12 hlavních prací ve dvou skupinách (#znacky, #hry), 8 na úvodní stránce, zbytek na /lab/
 *   - případové studie (co jsem dělal, jak, technický postup v <details>, vlastní projekt)
 *   - nikde zakázaná slova, starý titul ani zástupné obrázky
 *   - koncepty (draft: true) se nesestaví ani neodkazují, /lab/3d/ se neodkazuje
 *   - úvod drží text dole pod tváří, výzva v kontaktu je v klidové zóně 3D scény, etiketa lahvičky je v kartě celá
 *   - blok o AI agentech, stránka EZDraft a mapa webu jsou v tests/ezdraft.spec.ts
 *   - tlačítko CV jen se site.cv === true
 */
import { test, expect, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { site } from '../src/site.config';

const BASE = '/portfolio2/';
const PROJECTS = 'src/content/projects';

/** Hlavní práce v pořadí, jak je určil majitel. */
const BRANDS = [
  'cosmetic-bottles',
  'custom-cloth-solver',
  'button-device',
  'cat',
  'cloth',
  'car-body-detail',
  'geo-nodes-booleans',
  'uv-manipulation',
];
const GAMES = ['metahuman-marvelous-substance', 'metahuman-niagara-set-dressing', 'pcg-foliage', 'metahuman-likeness'];
const WORK = [...BRANDS, ...GAMES];
/** Úvodní stránka: střídavě značky a hry. */
const HOME = [
  'cosmetic-bottles',
  'metahuman-marvelous-substance',
  'cat',
  'metahuman-niagara-set-dressing',
  'custom-cloth-solver',
  'pcg-foliage',
  'button-device',
  'metahuman-likeness',
];
const TEXT_CARDS = ['blender-unreal-tool', 'ezdraft', 'ezmidistem'];

const files = readdirSync(`${PROJECTS}/cs`).map((f) => f.replace(/\.md$/, ''));
const source = (lang: string, slug: string) => readFileSync(`${PROJECTS}/${lang}/${slug}.md`, 'utf8');
const DRAFTS = files.filter((s) => ['cs', 'en'].some((l) => /^draft: true$/m.test(source(l, s))));
const PUBLISHED = files.filter((s) => !DRAFTS.includes(s));
const LAB = PUBLISHED.filter((s) => !WORK.includes(s));

/** Všechny stránky webu (bez /lab/3d/, která je jen zkušebna). */
const PATHS = ['', 'en/'].flatMap((l) => [
  l,
  `${l}projects/`,
  `${l}lab/`,
  `${l}ezdraft/`,
  ...PUBLISHED.map((s) => `${l}projects/${s}/`),
]);

/** Slugy karet ve výpisu (aktivní jazyk). */
const slugs = (page: Page, list: string) =>
  page
    .locator(`${list} .title a:visible`)
    .evaluateAll((as) => as.map((a) => a.getAttribute('href')!.split('/').filter(Boolean).pop()));

test.describe('výběr prací', () => {
  test('úvodní stránka má 8 prací, /projects/ všech 12 ve dvou skupinách', async ({ page }) => {
    await page.goto('');
    expect(await slugs(page, '#prace')).toEqual(HOME);
    for (const l of ['', 'en/']) {
      await page.goto(`${l}projects/`);
      expect(await slugs(page, '#znacky [data-project-list]')).toEqual(BRANDS);
      expect(await slugs(page, '#hry [data-project-list]')).toEqual(GAMES);
      await expect(page.locator('#znacky h2')).toBeVisible();
      await expect(page.locator('#hry h2')).toBeVisible();
      // pod hrami odkazy do Labu: pipeline a nástroje
      const links = await page.locator('[data-pipeline] a:visible').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(links.sort()).toEqual(
        [
          `${BASE}${l}lab/#lab-tools`,
          `${BASE}${l}projects/anim-retargeting-rigging-skinning/`,
          `${BASE}${l}projects/snow-master-material/`,
        ].sort(),
      );
    }
  });

  test('přímý odkaz #hry ukáže jen hry, bez posunu rozvržení; přepínač mění skupinu i adresu', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const current = page.locator('[data-work-switch] a[aria-current="true"]');
    await page.goto('projects/#hry');
    await page.waitForLoadState('load');
    await expect(page.locator('#hry')).toBeVisible();
    await expect(page.locator('#znacky')).toBeHidden();
    await expect(current).toHaveAttribute('data-group', 'hry');
    // nadpis skupiny je na obrazovce
    await expect(page.locator('#hry h2')).toBeInViewport();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).__cls), 'posun rozvržení').toBe(0);

    await page.locator('[data-work-switch] a[data-group="znacky"]').click();
    await expect(page.locator('#znacky')).toBeVisible();
    await expect(page.locator('#hry')).toBeHidden();
    expect(new URL(page.url()).hash).toBe('#znacky');
    // jazyk zachová skupinu
    await page.locator('[data-lang-switch]').click();
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe(`${BASE}en/projects/#znacky`);
    await expect(page.locator('#hry')).toBeHidden();

    await page.locator('[data-work-switch] a[data-group=""]').click();
    await expect(page.locator('#znacky')).toBeVisible();
    await expect(page.locator('#hry')).toBeVisible();
    await expect(current).toHaveCount(1);
    expect(new URL(page.url()).hash).toBe('');
    // karty odkryté přepnutím se po dojetí opravdu ukážou
    await page.locator('#hry .project-card').first().scrollIntoViewIfNeeded();
    await expect(page.locator('#hry .project-card').first()).toHaveCSS('opacity', '1');
  });

  test.describe('bez JavaScriptu', () => {
    test.use({ javaScriptEnabled: false });
    test('přepínač vede na dvě nadepsané části', async ({ page }) => {
      await page.goto('projects/#hry');
      await expect(page.locator('#znacky h2')).toBeVisible();
      await expect(page.locator('#hry h2')).toBeInViewport();
      await page.locator('[data-work-switch] a[data-group="znacky"]').click();
      await expect(page).toHaveURL(/#znacky$/);
      await expect(page.locator('#znacky h2')).toBeInViewport();
      await expect(page.locator('#hry h2')).toBeVisible();
    });
  });

  test('ostatní projekty jsou na /lab/, projekty bez obrázku jako textové karty', async ({ page }) => {
    for (const l of ['', 'en/']) {
      await page.goto(`${l}lab/`);
      const all = await slugs(page, '[data-lab-list]');
      expect([...all].sort()).toEqual([...LAB].sort());
      expect([...(await slugs(page, '[data-lab-list="tools"]'))].sort()).toEqual(TEXT_CARDS);
      await expect(page.locator('[data-lab-list="tools"] img')).toHaveCount(0);
      await expect(page.locator('[data-lab-list="tools"] .desc:visible')).toHaveCount(TEXT_CARDS.length);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, 'vodorovný posuvník').toBeLessThanOrEqual(0);
    }
  });

  test('na Lab vede odkaz z /projects/ i z patičky, detail z Labu vede zpět do Labu', async ({ page }) => {
    await page.goto('projects/');
    await expect(page.locator('[data-lab-link]')).toHaveAttribute('href', `${BASE}lab/`);
    await expect(page.locator(`#paticka-nav a[href="${BASE}lab/"]`)).toHaveCount(1);
    await page.goto('projects/pyrofx/');
    await expect(page.locator('.back a:visible')).toHaveAttribute('href', `${BASE}lab/`);
    const next = (await page.locator('.next-card').getAttribute('href'))!.split('/').filter(Boolean).pop()!;
    expect(LAB).toContain(next);
  });

  test('přepnutí jazyka na /lab/ na místě', async ({ page }) => {
    await page.goto('lab/');
    await page.waitForLoadState('load');
    await expect(page.locator('[data-lab-list] .title a:visible').first()).toHaveAttribute('href', /^\/portfolio2\/projects\//);
    await page.locator('[data-lang-switch]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(new URL(page.url()).pathname).toBe(`${BASE}en/lab/`);
    await expect(page.locator('[data-lab-list] .title a:visible').first()).toHaveAttribute('href', /^\/portfolio2\/en\/projects\//);
  });
});

test.describe('úvod', () => {
  test('dostupnost a odkaz na práce; text zůstává dole a nekryje tvář', async ({ page }, info) => {
    await page.goto('');
    await expect(page.locator('.hero-availability')).toHaveText(
      'Volný pro agentury, grafická i herní studia · Jižní Morava / Brno · nejraději na dálku',
      { useInnerText: true },
    );
    await expect(page.locator('.hero-work')).toHaveAttribute('href', '#prace');
    for (const l of ['', 'en/']) {
      await page.goto(l);
      // nástup jména (transform) nechat doběhnout
      await page.waitForTimeout(1600);
      const g = await page.evaluate(() => {
        const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const f = r('.hero-frame');
        const rel = (b: DOMRect) => ({
          top: (b.top - f.top) / f.height,
          right: (b.right - f.left) / f.width,
          bottom: (b.bottom - f.top) / f.height,
        });
        // tvář v renderu: podíl obrázku (změřeno ze souboru): ucho 0,18, u brady čelist 0,28; na telefonu končí nad textem
        const img = r('[data-twin] img');
        const chin = img.top + img.height * 0.93;
        const covers = (selector: string, from: number) =>
          [...document.querySelectorAll(selector)].some((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            // tlačítko: jeho plocha, ne skrytý popisek pro čtečky uvnitř
            const t = (e.matches('button') ? e : range).getBoundingClientRect();
            return t.width > 0 && t.right > img.left + img.width * from && t.top < chin - 8;
          });
        const a = r('.hero-work');
        const s = r('.hero-scroll');
        return {
          name: rel(r('.hero-name')),
          meta: rel(r('.hero-meta')),
          faceCovered: covers('.hero-name .line > span', 0.18) || covers('.focus-window', 0.28) || covers('.focus-toggle', 0.28),
          overlap: a.left < s.right && a.right > s.left && a.top < s.bottom && a.bottom > s.top,
        };
      });
      expect(g.name.top, `${l || 'cs'}: jméno je moc vysoko`).toBeGreaterThan(0.43);
      expect(g.faceCovered, `${l || 'cs'}: jméno nebo „Dělám …“ kryje tvář`).toBe(false);
      expect(g.meta.bottom, 'text přetekl rám').toBeLessThan(1);
      if (info.project.name === 'desktop') expect(g.meta.right, 'dostupnost je moc vpravo').toBeLessThan(0.65);
      expect(g.overlap, 'odkaz na práce se kryje s „Posuňte dolů“').toBe(false);
    }
  });

  test('kontakt: výzva zůstává v klidové zóně 3D scény', async ({ page }, info) => {
    const desktop = info.project.name === 'desktop';
    for (const l of ['', 'en/']) {
      await page.goto(l);
      await page.locator('#contact-title').scrollIntoViewIfNeeded();
      const g = await page.evaluate(() => {
        const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const c = r('.contact-card');
        const x = r('.contact-content');
        const title = r('#contact-title');
        const cta = r('.contact-actions');
        return {
          top: (title.top - c.top) / c.height,
          right: (x.right - c.left) / c.width,
          ctaGap: r('.marquee').top - cta.bottom,
          height: c.height / innerHeight,
        };
      });
      // tělesa vynechávají v < 0,14 a u < 0,3 (hero.ts, inCalmZone s rezervou 0,1)
      expect(g.top, `${l || 'cs'}: nadpis je nad klidovou zónou`).toBeGreaterThan(desktop ? 0.43 : 0.4);
      if (desktop) expect(g.right, 'text je vpravo mimo klidovou zónu').toBeLessThan(0.67);
      expect(g.ctaGap, 'tlačítka se kryjí s běžícím pásem').toBeGreaterThan(8);
      expect(g.height, 'scéna má mít stejnou výšku jako dřív v úvodu').toBeGreaterThan(0.95);
    }
  });

  test('příběh bez portrétu: nadpis vlevo a text vpravo vyplní sloupec, na telefonu pod sebou', async ({ page }, info) => {
    await page.goto('');
    await expect(page.locator('.gaze, [data-gaze]')).toHaveCount(0);
    const g = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const [body, title, text] = ['.profile-body', '.story-title', '.story-text'].map(r);
      return { left: title.left - body.left, right: body.right - text.right, beside: text.left >= title.right, topDiff: Math.abs(text.top - title.top) };
    });
    expect(Math.abs(g.left)).toBeLessThan(1);
    expect(Math.abs(g.right), 'vpravo od příběhu je díra').toBeLessThan(1);
    expect(g.beside).toBe(info.project.name === 'desktop');
    if (info.project.name === 'desktop') expect(g.topDiff).toBeLessThan(40);
  });

  test('příběh, spolupráce a dovednosti s doloženými pracemi', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('#profil .story-title')).toHaveText('Řídím vlaky. A stavím světy.', { useInnerText: true });
    await expect(page.locator('#profil .story .prose:visible')).toContainText('výpravčí u Správy železnic');
    await expect(page.locator('#kontakt .coop-list > div')).toHaveCount(3);
    await expect(page.locator('#dovednosti .skill:visible')).toHaveCount(4);
    // každá dovednost odkazuje aspoň na jednu existující práci
    for (const skill of await page.locator('#dovednosti .skill:visible').all()) {
      expect(await skill.locator('.proof a').count()).toBeGreaterThan(0);
    }
    const hrefs = await page.locator('#dovednosti .proof a:visible').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    for (const h of hrefs) expect(PUBLISHED).toContain(h.split('/').filter(Boolean).pop());
    await expect(page.locator('#dovednosti .exp:visible > li')).toHaveCount(3);
  });

  test('tlačítko CV odpovídá nastavení site.cv', async ({ page }) => {
    await page.goto('');
    const cv = page.locator('[data-cv-link]');
    await expect(cv).toHaveCount(site.cv ? 1 : 0);
    if (site.cv) await expect(cv).toHaveAttribute('href', `${BASE}cv/martin-luskac-cv.pdf`);
  });

  test('první karta: vidět je celá etiketa FACE SERUM', async ({ page }) => {
    await page.goto('');
    const img = page.locator('#prace .project-card img').first();
    await expect(img).toHaveAttribute('src', /cosmetic-bottles-1\.webp$/);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    // výřez obrázku v rámečku (object-fit: cover) v podílu výšky originálu
    const view = await img.evaluate((i: HTMLImageElement) => {
      const scale = Math.max(i.clientWidth / i.naturalWidth, i.clientHeight / i.naturalHeight);
      const y = parseFloat(getComputedStyle(i).objectPosition.split(' ')[1]) / 100;
      const h = i.naturalHeight * scale;
      const from = ((h - i.clientHeight) * y) / h;
      return { from, to: from + i.clientHeight / h };
    });
    // etiketa je v originálu 770 px vysokém mezi 360 a 568 px
    expect(view.from).toBeLessThan(360 / 770);
    expect(view.to).toBeGreaterThan(568 / 770);
  });
});

test.describe('případové studie', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'stačí jednou (desktop)'));

  test('každý projekt: co jsem dělal, jak, nástroje, vlastní projekt', async ({ request }) => {
    for (const l of ['cs', 'en']) {
      for (const s of PUBLISHED) {
        const html = await (await request.get(`${l === 'en' ? 'en/' : ''}projects/${s}/`)).text();
        for (const id of [`did-title-${l}`, `how-title-${l}`, `tools-title-${l}`]) {
          expect(html, `${l}/${s}: chybí ${id}`).toContain(`id="${id}"`);
        }
        const own = /^client: "?\S/m.test(source(l, s)) ? /Zakázka|Client project/ : /Vlastní projekt[\s\S]*Personal project/;
        expect(html, `${l}/${s}: chybí označení původu`).toMatch(own);
      }
    }
  });

  test('technický postup je sbalený a jde rozbalit', async ({ page }) => {
    await page.goto('projects/custom-cloth-solver/');
    const tech = page.locator('.tech:visible');
    await expect(tech.locator('.prose')).toBeHidden();
    await tech.locator('summary').click();
    await expect(tech.locator('.prose')).toBeVisible();
  });

  test('muž s kuší: postup od střihu po hotovou postavu', async ({ page }) => {
    await page.goto('projects/metahuman-marvelous-substance/');
    const steps = page.locator('.gallery--steps:visible > li');
    await expect(steps).toHaveCount(4);
    await expect(steps.first()).toContainText('Střihy');
    await expect(steps.last()).toContainText('Hotová postava');
    await expect(steps.filter({ hasText: 'Rigging kuše' }).locator('img')).toHaveCount(1);
    await expect(page.locator('main')).toContainText('Kuši jsem narigoval');
    await page.goto('projects/cat/');
    await expect(page.locator('main')).toContainText('Modelování podle referencí');
    await expect(page.locator('.gallery:visible > li')).toHaveCount(2);
    await expect(page.locator('.back a:visible')).toHaveAttribute('href', `${BASE}#prace`);
  });

  test('neoficiální práce to o sobě říkají', async ({ page }) => {
    const notes: Record<string, RegExp> = {
      'cosmetic-bottles': /neoficiální koncept.*CHVRCHES.*není nijak spojený/,
      'button-device': /neoficiální 3D studie.*bez spojení se značkou Teenage Engineering/,
      'car-body-detail': /neoficiální 3D studie.*bez spojení se značkou Porsche/,
    };
    for (const [slug, re] of Object.entries(notes)) {
      await page.goto(`projects/${slug}/`);
      await expect(page.locator('.note:visible')).toHaveText(re);
    }
  });
});

test.describe('co na webu nesmí být', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'stačí jednou (desktop)'));

  const BANNED = [
    // starý titul (bez her)
    /grafika pro značky(?! a hry)/i,
    /graphics for brands(?! and games)/i,
    /marketingov\S+ specialist/i,
    /marketing specialist/i,
    /multidisciplin/i,
    /kreativní(ho|m)? myšlení/i,
    /creative thinking/i,
    /mimořádně rychl/i,
    /exceptionally fast/i,
    /vášeň|vášní/i,
    /inovativní/i,
    /komplexní řešení/i,
    /pedagogick/i,
    /zástupn\S+ (obrázek|náhled)/i,
    /placeholder[^<>"{}]{0,30}(image|preview)/i,
    /již brzy|coming soon/i,
    /\bCanva\b/,
    /od skici/i,
  ];

  test('zakázaná slova, zástupné obrázky, koncepty a odkaz na zkušebnu', async ({ request }) => {
    expect(DRAFTS.length, 'test potřebuje aspoň jeden koncept (šablona zakázky)').toBeGreaterThan(0);
    // skrytý projekt se nesmí objevit ani adresou, ani jménem (v textu, v mapě webu, v návrzích vzhledu)
    const hidden = DRAFTS.flatMap((s) => [s, ...['cs', 'en'].map((l) => source(l, s).match(/^title: "?(.+?)"?$/m)![1])]).map((t) => t.toLowerCase());
    const found: string[] = [];
    for (const path of ['sitemap.xml', 'cv/', 'en/cv/', 'navrhy/', 'navrhy/a/', 'navrhy/b/', 'navrhy/c/', 'navrhy/d/']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      const text = (await res.text()).toLowerCase();
      for (const t of hidden) if (text.includes(t)) found.push(`${path}: skrytý projekt ${t}`);
    }
    for (const path of PATHS) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      const html = await res.text();
      for (const re of BANNED) if (re.test(html)) found.push(`${path}: ${html.match(re)![0]}`);
      if (/images\/projects\/[^"' ]+\.svg/.test(html)) found.push(`${path}: SVG místo obrázku projektu`);
      if (html.includes('/lab/3d/')) found.push(`${path}: odkaz na /lab/3d/`);
      if (html.includes('/lab/twin/')) found.push(`${path}: odkaz na /lab/twin/`);
      for (const t of hidden) if (html.toLowerCase().includes(t)) found.push(`${path}: skrytý projekt ${t}`);
    }
    expect(found).toEqual([]);
  });

  test('koncept nemá vlastní stránku', async ({ request }) => {
    for (const d of DRAFTS) {
      for (const l of ['', 'en/']) {
        expect((await request.get(`${l}projects/${d}/`)).status(), `${l}projects/${d}/`).toBe(404);
      }
    }
  });
});
