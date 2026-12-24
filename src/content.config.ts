import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { projectDisciplines, projectGroups, projectTypes } from './i18n/ui';

// Pages CMS může prázdná pole uložit jako `null` nebo '' – schéma to snese.
const optText = z
  .string()
  .nullish()
  .transform((v) => v ?? '');
const optPath = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null));
const list = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .nullish()
    .transform((v) => (v ?? []) as z.output<T>[]);

/**
 * Projekty: src/content/projects/<jazyk>/<slug>.md
 * Česká a anglická verze téhož projektu mají STEJNÝ název souboru (slug).
 * Cesty k obrázkům/modelům jsou relativní ke složce `public/`
 * (např. `/images/projects/cloth-1.webp`) – base `/portfolio2` se doplní sama.
 */
const projects = defineCollection({
  loader: glob({ pattern: '{cs,en}/*.md', base: './src/content/projects' }),
  schema: z.object({
    /** Název pro lidi, ne název techniky. */
    title: z.string(),
    /** Jedna věta: co to je a k čemu by se to hodilo (karta, meta description). */
    description: z.string(),
    /** Delší znění pro úvod detailu (volitelné, jinak `description`). */
    lead: optText,
    /** Pro koho zakázka vznikla. Prázdné = „Vlastní projekt“. */
    client: optText,
    /** „Co jsem dělal“ – moje role v odrážkách. */
    did: list(z.string()),
    /** „Jak“ – 2–4 srozumitelné věty. Technické detaily patří do těla souboru („Technický postup“). */
    how: optText,
    /** Mezikrok, který ještě chybí: seznam pro majitele, na webu není (zapíná se `missingSteps` v src/site.config.ts). */
    missingStep: optText,
    /** Upřesnění, které musí být vidět (neoficiální koncept, bez spojení se značkou…). */
    note: optText,
    /** Pořadí v Labu (menší = dřív). Pořadí hlavních prací je v `src/site.config.ts` → `work`. */
    order: z.number().nullish().transform((v) => v ?? null),
    /** Volitelné – bez data se datum na webu nezobrazí. */
    date: z.coerce.date().nullish().transform((v) => v ?? null),
    /**
     * Skupina: `brands` = Značky a reklama, `games` = Hry a real-time. U hlavních prací povinná
     * (část na /projects/); projekt z Labu s `games` se odkáže pod hrami.
     */
    group: z.enum(projectGroups).nullish().transform((v) => v ?? null),
    types: z.array(z.enum(projectTypes)).min(1),
    /** Disciplína (Procedurální, Simulace, Postavy…) – 1–2 na projekt, nepovinné. */
    disciplines: list(z.enum(projectDisciplines)),
    tools: list(z.string()),
    /** Hlavní obrázek; bez něj se projekt zobrazí jako řádek s textem. Práce z úvodu mají obrázek ze src/lib/home.ts. */
    thumbnail: optPath,
    /** Menší verze náhledu pro karty (volitelné, jinak se použije `thumbnail`). */
    thumbnailSmall: optPath,
    thumbnailAlt: optText,
    /** Výřez v kartě 4 : 3 (CSS object-position, např. "50% 66%"). */
    thumbnailPosition: optText,
    /** Galerie; s popisky (`caption`) se ukáže jako očíslovaný postup s obrázky bez ořezu. */
    gallery: list(z.object({ src: z.string(), thumb: optPath, alt: optText, caption: optText })),
    model: optPath,
    modelAlt: optText,
    /** Videa z YouTube/Vimeo. YouTube Shorts se automaticky zobrazí na výšku. */
    videos: list(
      z.object({
        url: z.string().refine((v) => /^https:\/\//.test(v), {
          message: 'Video musí být celá adresa https://… (YouTube nebo Vimeo)',
        }),
        label: optText,
        vertical: z.boolean().nullish().transform((v) => v ?? null),
      }),
    ),
    links: list(z.object({ label: z.string(), url: z.url() })),
    /** Koncept: projekt se nikde nesestaví ani neodkáže (stačí v jednom jazyce). */
    draft: z.boolean().nullish().transform((v) => v ?? false),
  }),
});

/** Profil, příběh, dovednosti a zkušenosti na úvodní stránce: src/content/about/cs.md a en.md (tělo souboru = příběh) */
const about = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/about' }),
  schema: z.object({
    title: z.string(),
    lead: z.string(),
    /** Nadpis příběhu (text příběhu je tělo souboru). */
    storyTitle: z.string(),
    /** Dovednosti podle toho, co klient dostane; `work` = slugy prací, které je dokládají. */
    skillGroups: list(
      z.object({
        name: z.string(),
        items: z.string(),
        work: list(z.object({ project: z.string(), label: optText })),
      }),
    ),
    experience: list(
      z.object({
        period: z.string(),
        role: z.string(),
        org: optText,
        text: optText,
      }),
    ),
    education: list(z.object({ period: z.string(), title: z.string(), text: optText })),
    languages: list(z.string()),
  }),
});

/**
 * Kontakty: src/content/site/contact.yml – seznam sítí a profilů (název + odkaz).
 * E-mail a GitHub zůstávají v `src/site.config.ts`.
 */
const site = defineCollection({
  loader: glob({ pattern: 'contact.yml', base: './src/content/site' }),
  schema: z.object({
    socials: list(
      z.object({
        label: z.string().min(1),
        url: z.string().refine((v) => /^https:\/\/\S+$/.test(v), {
          message: 'Odkaz na síť musí být celá adresa https://…',
        }),
        /** Volitelný text odkazu; jinak se použije přezdívka z adresy. */
        handle: optText,
      }),
    ),
  }),
});

/** Stránka /ezdraft/: src/content/ezdraft/cs.yml a en.yml (stejné klíče). */
const titled = { title: z.string(), text: z.string() };
const link = z.object({ label: z.string(), url: z.url() });
const ezdraft = defineCollection({
  loader: glob({ pattern: '{cs,en}.yml', base: './src/content/ezdraft' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    status: z.string(),
    lead: z.string(),
    intro: z.string(),
    /** nápis v zástupném místě pro ukázku aplikace */
    demo: z.string(),
    why: z.object(titled),
    today: z.object({ title: z.string(), items: z.array(z.string()), gamesTitle: z.string(), games: z.string() }),
    /** plán, ne hotové funkce – na stránce oddělený štítkem `tag` */
    plan: z.object({ ...titled, tag: z.string(), items: z.array(z.string()) }),
    process: z.object({
      ...titled,
      back: z.string(),
      steps: z.array(z.object({ name: z.string(), text: z.string() })).length(5),
    }),
    stops: z.object({
      title: z.string(),
      items: z.array(z.object({ name: z.string(), text: z.string(), link: link.optional() })),
    }),
    repo: z.object({ ...titled, label: z.string(), url: z.url() }),
  }),
});

export const collections = { projects, about, site, ezdraft };
