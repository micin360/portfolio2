/**
 * Obří nadpisy (BigText.astro): písmena sousedních řádků se nedotýkají, ani s háčky, čárkami a dotahy.
 * Měří se vykreslené body: nadpisy stránky se překreslí pod sebe, řádky střídavě červeně a modře,
 * a ve sloupcích bodů se hledá místo, kde na sebe barvy narazí.
 */
import { expect, test, type Page } from '@playwright/test';
import { HOME_WORKS } from '../src/lib/home';

const PAGES = ['', 'projects/', 'lab/', 'ezdraft/', ...HOME_WORKS.map((w) => `projects/${w.slug}/`)];
const SIZES = { android: [{ width: 360, height: 800 }, { width: 768, height: 1024 }], desktop: [{ width: 1440, height: 900 }] };

async function touching(page: Page) {
  const groups = await page.evaluate(() => {
    const sheet = document.createElement('div');
    sheet.style.cssText = 'position:relative;background:#fff';
    const list: { name: string; size: number; lines: number }[] = [];
    const heads = new Set([...document.querySelectorAll<HTMLElement>('main .big')].filter((b) => b.getClientRects().length).map((b) => b.closest<HTMLElement>('h1, h2, h3') ?? b.parentElement!));
    for (const head of heads) {
      const bigs = [...head.querySelectorAll<HTMLElement>('.big')].filter((b) => b.getClientRects().length);
      const box = document.createElement('div');
      box.style.cssText = 'display:flow-root;padding:40px 8px;white-space:nowrap';
      let line = -1;
      let last = -Infinity;
      const size = parseFloat(getComputedStyle(bigs[0]).fontSize);
      for (const big of bigs) {
        const cs = getComputedStyle(big);
        const copy = document.createElement('div');
        copy.style.cssText = `font:${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily};font-stretch:${cs.fontStretch};letter-spacing:${cs.letterSpacing};text-rendering:geometricPrecision;margin:${cs.marginTop} 0 ${cs.marginBottom}`;
        for (const ln of big.querySelectorAll<HTMLElement>('.ln')) {
          const range = document.createRange();
          range.selectNodeContents(ln);
          const top = range.getBoundingClientRect().top;
          let row = copy.lastElementChild as HTMLElement | null;
          if (!row || Math.abs(top - last) > 2) {
            line++;
            last = top;
            row = document.createElement('div');
            row.style.color = line % 2 ? '#00f' : '#f00';
            copy.append(row);
          } else row.append(' ');
          row.append(ln.innerText.trim());
        }
        box.append(copy);
      }
      if (!line) continue;
      sheet.append(box);
      list.push({ name: head.innerText.trim().replace(/\s+/g, ' '), size, lines: line + 1 });
    }
    document.body.className = '';
    document.body.style.cssText = 'display:block;background:#fff';
    document.body.replaceChildren(sheet);
    scrollTo({ top: 0, behavior: 'instant' });
    return list.map((g, i) => {
      const b = sheet.children[i].getBoundingClientRect();
      return { ...g, top: Math.round(b.top), bottom: Math.round(b.bottom) };
    });
  });
  if (!groups.length) return { groups, bad: [] };
  const png = (await page.screenshot({ fullPage: true, scale: 'css' })).toString('base64');
  const gaps = await page.evaluate(
    async ({ data, groups }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.width, img.height];
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return groups.map((g) => {
        const h = g.bottom - g.top;
        const { data: d } = ctx.getImageData(0, g.top, c.width, h);
        let gap = Infinity;
        for (let x = 0; x < c.width; x++) {
          let ink = 0;
          let at = 0;
          for (let y = 0; y < h; y++) {
            const i = (y * c.width + x) * 4;
            if (d[i + 1] > 128) continue;
            const kind = d[i] > d[i + 2] ? 1 : 2;
            if (ink && kind !== ink) gap = Math.min(gap, y - at - 1);
            ink = kind;
            at = y;
          }
        }
        return gap / g.size;
      });
    },
    { data: png, groups },
  );
  return { groups, bad: groups.flatMap((g, i) => (gaps[i] < 0.03 ? [`${g.name}: mezera ${(gaps[i] * 100).toFixed(1)} % písma`] : [])) };
}

for (const [project, sizes] of Object.entries(SIZES)) {
  for (const size of sizes) {
    for (const lang of ['', 'en/']) {
      test(`${size.width} px /${lang}: řádky obřích nadpisů se nedotýkají, úvod i vnitřní stránky`, async ({ page }, info) => {
        test.skip(info.project.name !== project, 'jiné zařízení');
        test.setTimeout(120_000);
        await page.setViewportSize(size);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const bad: string[] = [];
        let count = 0;
        for (const path of PAGES) {
          await page.goto(`${lang}${path}?3d=off`);
          await page.evaluate(() => document.fonts.ready);
          const got = await touching(page);
          count += got.groups.length;
          bad.push(...got.bad.map((b) => `/${lang}${path} ${b}`));
        }
        expect(count, 'víceřádkové nadpisy').toBeGreaterThan(size.width < 768 ? 25 : 10);
        expect(bad, bad.join('\n')).toEqual([]);
      });
    }
  }
}
