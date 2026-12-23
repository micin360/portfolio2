import { defaultLang, languages, ui, type Lang, type UiKey } from './ui';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // '/portfolio'

export function isLang(value: string | undefined): value is Lang {
  return !!value && value in languages;
}

/** Jazyk podle URL (`/portfolio/en/...` → en, jinak cs). */
export function getLangFromUrl(url: URL): Lang {
  const [, first] = stripBase(url.pathname).split('/');
  return isLang(first) ? first : defaultLang;
}

export function useTranslations(lang: Lang) {
  return function t(key: UiKey): string {
    return ui[lang][key] ?? ui[defaultLang][key];
  };
}

/** Odstraní base (`/portfolio`) ze začátku cesty. */
export function stripBase(pathname: string): string {
  if (BASE && pathname.startsWith(BASE)) {
    const rest = pathname.slice(BASE.length);
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  return pathname;
}

/** Přidá base k cestě do `public/` (obrázky, modely). Absolutní URL nechá být. */
export function withBase(path: string): string {
  if (/^(https?:)?\/\//.test(path) || path.startsWith('data:')) return path;
  return `${BASE}/${path.replace(/^\//, '')}`;
}

/**
 * Lokalizovaná interní cesta stránky, vždy s base a koncovým lomítkem.
 * `localizePath('en', '/projects/')` → `/portfolio/en/projects/`
 */
export function localizePath(lang: Lang, path = '/'): string {
  let clean = `/${path.replace(/^\/+/, '')}`;
  if (!clean.endsWith('/')) clean += '/';
  const prefix = lang === defaultLang ? '' : `/${lang}`;
  return `${BASE}${prefix}${clean}`;
}

/** Stejná stránka v jiném jazyce (slugy projektů jsou v obou jazycích shodné). */
export function translatePath(url: URL, target: Lang): string {
  const parts = stripBase(url.pathname).split('/').filter(Boolean);
  if (isLang(parts[0])) parts.shift();
  return localizePath(target, parts.join('/'));
}

export function formatDate(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(ui[lang]['date.locale'], {
    year: 'numeric',
    month: 'long',
  }).format(date);
}
