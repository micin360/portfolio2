/**
 * Přepnutí jazyka na místě (bez načtení stránky). Viz src/i18n/bi.ts.
 * Texty přepne CSS podle html[lang]; tady se přepíšou atributy, <title>,
 * meta description, adresa (history.replaceState) a uloží se volba.
 */
export type Lang = 'cs' | 'en';

const root = document.documentElement;

export const currentLang = (): Lang => (root.lang === 'en' ? 'en' : 'cs');

function applyAttrs(lang: Lang) {
  const prefix = `data-${lang}-`;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith(prefix)) el.setAttribute(name.slice(prefix.length), value);
    }
  }
}

/**
 * Sekce, podle které se po přepnutí drží pozice: texty mají v druhém jazyce jinou
 * délku, takže by se obsah pod lištou posunul. Sekce, ve které uživatel je,
 * zůstane na stejném místě obrazovky.
 */
function scrollAnchor(): HTMLElement | null {
  // hranice pod horní lištou (tam dojede kotva sekce: scroll-padding-top)
  const line = (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0) + 2;
  let above: HTMLElement | null = null;
  let below: HTMLElement | null = null;
  for (const s of document.querySelectorAll<HTMLElement>('main > section[id]')) {
    if (!s.getClientRects().length) continue; // skrytá skupina prací (/projects/)
    if (s.getBoundingClientRect().top <= line) above = s;
    else if (!below) below = s;
  }
  // začátek další sekce je vidět kousek pod lištou → držet ten
  if (below && below.getBoundingClientRect().top - line < window.innerHeight * 0.3) return below;
  return above;
}

export function setLang(lang: Lang) {
  if (lang === currentLang()) return;
  const anchor = scrollAnchor();
  const before = anchor?.getBoundingClientRect().top ?? 0;
  // vlastní korekce pozice místo ukotvení prohlížeče (to by se s ní sčítalo)
  root.style.overflowAnchor = 'none';

  root.lang = lang;
  applyAttrs(lang);
  const title = root.getAttribute(`data-title-${lang}`);
  if (title) document.title = title;
  const desc = root.getAttribute(`data-desc-${lang}`);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (desc && meta) meta.content = desc;
  const url = root.getAttribute(`data-url-${lang}`);
  if (url) history.replaceState(history.state, '', url + location.search + location.hash);
  try {
    localStorage.setItem('lang', lang);
  } catch {
    /* soukromý režim – volba platí jen pro tuto stránku */
  }

  // stejná sekce na stejném místě obrazovky (bez plynulého posunu);
  // ještě jednou v dalším snímku, kdyby se rozvržení dopočítalo později
  const keep = () => {
    if (!anchor) return;
    const diff = anchor.getBoundingClientRect().top - before;
    if (Math.abs(diff) > 0.5) window.scrollTo({ top: window.scrollY + diff, behavior: 'instant' });
  };
  keep();
  requestAnimationFrame(() => {
    keep();
    root.style.overflowAnchor = '';
  });
  window.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}

// jazyk z uložené volby nastavil už inline skript v <head> (texty);
// atributy v HTML jsou ve jazyce adresy – srovnat
if (root.lang !== root.dataset.builtLang) applyAttrs(currentLang());
