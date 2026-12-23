/**
 * Dvojjazyčné stránky: každá stránka nese češtinu i angličtinu a jazyk se přepíná
 * na místě (bez načtení stránky).
 * - texty: dvojice `<span data-l="cs">…</span><span data-l="en">…</span>` (komponenta T,
 *   bloky obsahu s `data-l`); neaktivní jazyk skryje CSS podle `html[lang]`, který
 *   inline skript v <head> nastaví ještě před vykreslením → nic neproblikne
 * - atributy (aria-label, alt, title, href…): aktuální hodnota + `data-cs-<atribut>`
 *   a `data-en-<atribut>`; při přepnutí je přepíše src/scripts/i18n.ts
 */
import { languages, ui, type Lang, type UiKey } from './ui';
import { localizePath } from './utils';

export const LANGS = Object.keys(languages) as Lang[];

/** Hodnota v obou jazycích. */
export type Bi = Record<Lang, string>;

/** Text ze slovníku v obou jazycích. */
export const tt = (key: UiKey): Bi => ({ cs: ui.cs[key], en: ui.en[key] ?? ui.cs[key] });

/** Stejná hodnota pro oba jazyky. */
export const same = (value: string): Bi => ({ cs: value, en: value });

/** Lokalizovaná cesta v obou jazycích (`/portfolio/x/`, `/portfolio/en/x/`). */
export const biPath = (path: string, hash = ''): Bi => ({
  cs: localizePath('cs', path) + hash,
  en: localizePath('en', path) + hash,
});

/**
 * Atributy, které se při přepnutí jazyka přepíší. Použití: `<a {...biAttrs(lang, { href })}>`.
 * Když jsou obě hodnoty stejné, vrátí jen obyčejný atribut.
 */
export function biAttrs(lang: Lang, attrs: Record<string, Bi>): Record<string, string> {
  const out: Record<string, string> = {};
  let dynamic = false;
  for (const [name, v] of Object.entries(attrs)) {
    out[name] = v[lang];
    if (v.cs === v.en) continue;
    dynamic = true;
    for (const l of LANGS) out[`data-${l}-${name}`] = v[l];
  }
  if (dynamic) out['data-i18n'] = '';
  return out;
}
