import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang, ProjectGroup, UiKey } from '../i18n/ui';
import { site } from '../site.config';

export type Project = CollectionEntry<'projects'>;

/** `cs/ezdraft` → `ezdraft` */
export function projectSlug(entry: Project): string {
  return entry.id.split('/').slice(1).join('/');
}

export function projectLang(entry: Project): Lang {
  return entry.id.split('/')[0] as Lang;
}

/**
 * Publikované projekty daného jazyka: podle `order`, pak od nejnovějšího.
 * `draft: true` v kterémkoli jazyce schová obě verze.
 */
export async function getProjects(lang: Lang): Promise<Project[]> {
  const every = await getCollection('projects');
  const drafts = new Set(every.filter((p) => p.data.draft).map(projectSlug));
  const all = every.filter((p) => projectLang(p) === lang && !drafts.has(projectSlug(p)));
  const orderOf = (p: Project) => p.data.order ?? Number.POSITIVE_INFINITY;
  const timeOf = (p: Project) => p.data.date?.valueOf() ?? 0;
  return all.sort(
    (a, b) =>
      orderOf(a) - orderOf(b) || timeOf(b) - timeOf(a) || a.data.title.localeCompare(b.data.title),
  );
}

/** Projekt v obou jazycích (chybí-li překlad, použije se druhá verze). */
export type ProjectPair = Record<Lang, Project>;

/** Všechny projekty jako dvojice cs/en podle slugu, v pořadí české verze. */
export async function getProjectPairs(): Promise<ProjectPair[]> {
  const [cs, en] = await Promise.all([getProjects('cs'), getProjects('en')]);
  const enBySlug = new Map(en.map((p) => [projectSlug(p), p]));
  const csSlugs = new Set(cs.map(projectSlug));
  return [
    ...cs.map((p) => ({ cs: p, en: enBySlug.get(projectSlug(p)) ?? p })),
    ...en.filter((p) => !csSlugs.has(projectSlug(p))).map((p) => ({ cs: p, en: p })),
  ];
}

/** Skupiny hlavních prací; `id` = kotva na /projects/ (stejná v obou jazycích, dá se poslat jako odkaz). */
export const WORK_GROUPS = [
  { id: 'znacky', group: 'brands', key: 'group.brands' },
  { id: 'hry', group: 'games', key: 'group.games' },
] as const satisfies readonly { id: string; group: ProjectGroup; key: UiKey }[];

/**
 * Hlavní práce v pořadí ze `site.work`, výběr na úvodní stránku (`site.home`)
 * a ostatní projekty (Lab) podle `order`.
 */
export async function getWork(): Promise<{ main: ProjectPair[]; home: ProjectPair[]; lab: ProjectPair[] }> {
  const pairs = await getProjectPairs();
  const bySlug = new Map(pairs.map((p) => [projectSlug(p.cs), p]));
  const pick = (slugs: string[]) => slugs.flatMap((s) => bySlug.get(s) ?? []);
  const main = pick(site.work);
  const lost = main.filter((p) => !p.cs.data.group).map((p) => projectSlug(p.cs));
  if (lost.length) throw new Error(`Hlavní práce bez pole group (brands | games): ${lost.join(', ')}`);
  return {
    main,
    home: pick(site.home),
    lab: pairs.filter((p) => !site.work.includes(projectSlug(p.cs))),
  };
}

/** Je video na výšku? Ruční nastavení má přednost, jinak YouTube Shorts = na výšku. */
export function isVerticalVideo(url: string, vertical: boolean | null = null): boolean {
  if (vertical !== null) return vertical;
  try {
    return /(^|\.)youtube\.com$/.test(new URL(url).hostname) && new URL(url).pathname.startsWith('/shorts/');
  } catch {
    return false;
  }
}

/** Převede odkaz na YouTube/Vimeo na adresu pro <iframe>. Jinak `null`. */
export function toEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') {
      return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const id =
        u.searchParams.get('v') ??
        u.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = u.pathname.match(/(\d+)/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}?dnt=1` : null;
    }
  } catch {
    /* neplatná URL */
  }
  return null;
}
