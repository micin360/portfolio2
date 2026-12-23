import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { projectDisciplines, projectTypes } from './i18n/ui';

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
 * (např. `/images/projects/ezdraft.svg`) – base `/portfolio` se doplní sama.
 */
const projects = defineCollection({
  loader: glob({ pattern: '{cs,en}/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    /** Pořadí ve výpisu (menší = dřív). Projekty bez pořadí jsou na konci. */
    order: z.number().nullish().transform((v) => v ?? null),
    /** Volitelné – bez data se datum na webu nezobrazí. */
    date: z.coerce.date().nullish().transform((v) => v ?? null),
    types: z.array(z.enum(projectTypes)).min(1),
    /** Disciplína (Procedurální, Simulace, Postavy…) – 1–2 na projekt, nepovinné. */
    disciplines: list(z.enum(projectDisciplines)),
    tags: list(z.string()),
    tools: list(z.string()),
    thumbnail: z.string(),
    /** Menší verze náhledu pro karty (volitelné, jinak se použije `thumbnail`). */
    thumbnailSmall: optPath,
    thumbnailAlt: optText,
    gallery: list(z.object({ src: z.string(), thumb: optPath, alt: optText })),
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
    featured: z.boolean().nullish().transform((v) => v ?? false),
    draft: z.boolean().nullish().transform((v) => v ?? false),
  }),
});

/** Stránka „O mně“: src/content/about/cs.md a en.md */
const about = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/about' }),
  schema: z.object({
    title: z.string(),
    lead: z.string(),
    photo: optPath,
    photoAlt: optText,
    /** Volné štítky dovedností (zobrazí se, jen když nejsou vyplněné skupiny). */
    skills: list(z.string()),
    skillGroups: list(z.object({ name: z.string(), items: z.string() })),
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
    interests: optText,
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

export const collections = { projects, about, site };
