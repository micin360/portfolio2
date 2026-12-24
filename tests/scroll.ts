/** Společné pomůcky pro posun v testech. */
import type { CDPSession, Page } from '@playwright/test';

/** Vypne přichytávání na dotyku: pro testy, které potřebují stát na libovolném místě. Volat před goto. */
export async function freeScroll(page: Page) {
  await page.addInitScript(() => {
    const css = new CSSStyleSheet();
    css.replaceSync('html { scroll-snap-type: none !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
  });
}

/** Média jako na skutečném dotykovém zařízení (hover: none, pointer: coarse). */
export async function touchMedia(cdp: CDPSession) {
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'hover', value: 'none' },
      { name: 'any-hover', value: 'none' },
      { name: 'pointer', value: 'coarse' },
      { name: 'any-pointer', value: 'coarse' },
    ],
  });
}

/** Tah prstem svisle o `distance` px (kladné = obsah nahoru, posun dolů). `hold`: na konci prst zastaví, takže švih nedojíždí. */
export async function swipe(page: Page, cdp: CDPSession, distance: number, hold = false) {
  const vp = page.viewportSize()!;
  const x = Math.round(vp.width / 2);
  const y = vp.height / 2 + distance / 2;
  const point = (py: number) => [{ x, y: Math.round(py), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(y) });
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y - (distance * i) / steps) });
    await page.waitForTimeout(16);
  }
  if (hold) {
    await page.waitForTimeout(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y - distance) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Počká, až se posun zastaví, a vrátí scrollY. */
export async function settledY(page: Page) {
  return page.evaluate(async () => {
    let prev = -1;
    let same = 0;
    for (let i = 0; i < 80 && same < 4; i++) {
      await new Promise((r) => setTimeout(r, 60));
      same = Math.abs(scrollY - prev) < 0.5 ? same + 1 : 0;
      prev = scrollY;
    }
    return scrollY;
  });
}
