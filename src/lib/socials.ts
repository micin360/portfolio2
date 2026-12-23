import { getEntry } from 'astro:content';
import type { IconName } from '../components/Icon.astro';

export interface Social {
  label: string;
  url: string;
  /** Text odkazu – přezdívka (`@micin360`), případně adresa bez `https://`. */
  handle: string;
  icon: IconName;
}

const brandIcons: [RegExp, IconName][] = [
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(x|twitter)\.com$/, 'x'],
  [/(^|\.)(facebook|fb)\.com$/, 'facebook'],
  [/(^|\.)github\.com$/, 'github'],
];

/** Ikona podle domény; neznámá síť dostane obecnou ikonu odkazu. */
export function socialIcon(url: string): IconName {
  try {
    const host = new URL(url).hostname;
    return brandIcons.find(([re]) => re.test(host))?.[1] ?? 'link';
  } catch {
    return 'link';
  }
}

/**
 * Viditelná přezdívka z adresy profilu: `https://x.com/micin_360` → `@micin_360`,
 * `https://www.youtube.com/@micin360` → `@micin360`. Když se z adresy přezdívka
 * poznat nedá (parametry, soubor, žádná cesta), vrátí adresu bez `https://`.
 */
export function socialHandle(url: string): string {
  const plain = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  try {
    const u = new URL(url);
    const last = u.pathname.split('/').filter(Boolean).pop();
    if (!last || u.search || last.includes('.')) return plain;
    const name = decodeURIComponent(last);
    return name.startsWith('@') ? name : `@${name}`;
  } catch {
    return plain;
  }
}

/** Sítě ze `src/content/site/contact.yml` (upravuje se v Pages CMS). */
export async function getSocials(): Promise<Social[]> {
  const entry = await getEntry('site', 'contact');
  return (entry?.data.socials ?? []).map((s) => ({
    label: s.label,
    url: s.url,
    handle: s.handle || socialHandle(s.url),
    icon: socialIcon(s.url),
  }));
}
