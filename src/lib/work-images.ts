/**
 * Hlavní obrázek práce pro detail, výpisy a „Další projekt“: stejný jako na úvodní stránce
 * (src/lib/home.ts), jinak náhled z textů projektu. Rozměry se čtou ze souboru při sestavení.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageMetadata } from 'astro/assets/utils';
import type { Bi } from '../i18n/bi';
import { HOME_WORKS } from './home';
import { projectSlug, type Project, type ProjectPair } from './projects';

interface Crop {
  /** poměr stran na detailu, když se nemá ukázat celý soubor */
  ratio?: number;
  /** výřez na detailu (object-position) */
  pos?: string;
  /** karta: poměr stran okna uprostřed rámečku, zbytek vyplní barva práce */
  box?: number;
  /** karta: výřez (object-position) */
  cardPos?: string;
  /** karta: jakou část výšky shora schovat */
  trim?: number;
}

const CROPS: Record<string, Crop> = {
  // soubor má po stranách černé pruhy
  'metahuman-likeness': { ratio: 1, box: 1 },
  // soubor má nahoře bílý pruh
  'lilith-sculpting': { ratio: 1.885, pos: '50% 100%', trim: 0.055 },
  cat: { box: 1 },
  'button-device': { box: 0.8, cardPos: '50% 49%' },
  'car-body-detail': { cardPos: '50% 69%' },
  'metahuman-niagara-set-dressing': { cardPos: '60% 50%' },
};

const sizes = new Map<string, Promise<{ w: number; h: number }>>();

/** Rozměry obrázku ze složky public/. */
export function imageSize(src: string) {
  let size = sizes.get(src);
  if (!size) {
    size = imageMetadata(readFileSync(join(process.cwd(), 'public', src)), src).then((m) => ({ w: m.width, h: m.height }));
    sizes.set(src, size);
  }
  return size;
}

/** Popis obrázku z textů projektu (náhled nebo galerie). */
export function imageAlt(p: Project, src: string): string {
  const d = p.data;
  return (d.thumbnail === src ? d.thumbnailAlt : d.gallery.find((g) => g.src === src)?.alt) ?? '';
}

export interface WorkImage {
  src: string;
  w: number;
  h: number;
  /** menší verze pro karty */
  small: { src: string; w: number } | null;
  alt: Bi;
  /** poměr stran na detailu */
  ratio: number;
  pos: string;
  box: number | null;
  cardPos: string;
  trim: number;
  /** velmi tmavý render se zesvětlí stejně jako v úvodu */
  brighten: boolean;
}

export async function mainImage(pair: ProjectPair): Promise<WorkImage | null> {
  const slug = projectSlug(pair.cs);
  const d = pair.cs.data;
  const home = HOME_WORKS.find((w) => w.slug === slug);
  const src = home?.img.src ?? d.thumbnail;
  if (!src) return null;
  const { w, h } = await imageSize(src);
  const isThumb = src === d.thumbnail;
  const small = isThumb ? d.thumbnailSmall : d.gallery.find((g) => g.src === src)?.thumb;
  const crop = CROPS[slug] ?? {};
  return {
    src,
    w,
    h,
    small: small ? { src: small, w: (await imageSize(small)).w } : null,
    alt: home?.alt ?? { cs: imageAlt(pair.cs, src), en: imageAlt(pair.en, src) },
    ratio: crop.ratio ?? w / h,
    pos: crop.pos ?? '50% 50%',
    box: crop.box ?? null,
    cardPos: crop.cardPos ?? ((isThumb && d.thumbnailPosition) || '50% 50%'),
    trim: crop.trim ?? 0,
    brighten: home?.brighten ?? false,
  };
}

export interface GalleryItem {
  src: string;
  alt: string;
  caption: string;
  w: number;
  h: number;
  /** celá šířka, polovina dvojice (podíl šířky řádku) nebo samotný obrázek na výšku */
  layout: 'full' | 'pair' | 'solo';
  share: number;
}

/** Od tohoto poměru stran jde obrázek přes celou šířku, užší stojí ve dvojici. */
const WIDE = 1.3;

/**
 * Ostatní obrázky projektu: náhled, když je hlavní obrázek jiný, a galerie bez hlavního obrázku.
 * Dva užší za sebou stojí vedle sebe stejně vysoké.
 */
export async function galleryOf(p: Project, main: string | null): Promise<GalleryItem[]> {
  const d = p.data;
  const all = [
    ...(d.thumbnail ? [{ src: d.thumbnail, alt: d.thumbnailAlt, caption: '' }] : []),
    ...d.gallery.map(({ src, alt, caption }) => ({ src, alt, caption })),
  ].filter((g) => g.src !== main);
  const items = await Promise.all(all.map(async (g) => ({ ...g, ...(await imageSize(g.src)) })));
  const out: GalleryItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const [a, b] = [items[i], items[i + 1]];
    const [ra, rb] = [a.w / a.h, b ? b.w / b.h : WIDE];
    if (ra >= WIDE) out.push({ ...a, layout: 'full', share: 1 });
    else if (rb >= WIDE || a.caption) out.push({ ...a, layout: 'solo', share: 1 });
    else {
      out.push({ ...a, layout: 'pair', share: ra / (ra + rb) }, { ...b, layout: 'pair', share: rb / (ra + rb) });
      i++;
    }
  }
  return out;
}
