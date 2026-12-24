/**
 * Ukázky k oblastem z části „Co dělám“ (SERVICES v home.ts) pro pás SampleCarousel.astro.
 * Přednost mají věci, které nejsou mezi pracemi nahoře na úvodní stránce (HOME_WORKS); ty jen doplňují
 * oblast, která by jinak měla méně než tři ukázky.
 *
 * Názvy, popisy obrázků a upozornění se berou z textů projektů, rozměry ze souborů. Když něco chybí
 * (projekt, soubor, popis obrázku, barva), sestavení skončí chybou.
 */
import { biPath, type Bi } from '../i18n/bi';
import { HOME_WORKS, SERVICES } from './home';
import { getProjectPairs, projectSlug } from './projects';
import { WORK_COLORS } from './work-colors';
import { imageAlt, imageSize } from './work-images';

/** zleva, shora, zprava, zdola (podíly šířky a výšky souboru) */
type Box = [number, number, number, number];

interface SampleRef {
  slug: string;
  /** soubor z náhledu nebo galerie projektu */
  src: string;
  /** To podstatné z obrázku: okraje kolem se smí oříznout, tahle část nikdy. */
  focus: Box;
  /** jakou část výšky shora nikdy neukazovat (pruh v souboru) */
  trim?: number;
  /** jiný název než název projektu */
  label?: Bi;
}

const P = '/images/projects/';
const MIN_SAMPLES = 3;

/** Klíč je český název oblasti ze SERVICES. */
const SAMPLES: Record<string, SampleRef[]> = {
  // disciplínu „product“ mají jen tři práce a všechny jsou i nahoře na úvodní stránce
  'Produktové rendery': [
    { slug: 'cosmetic-bottles', src: `${P}cosmetic-bottles-2.webp`, focus: [0.43, 0.1, 0.57, 0.83] },
    { slug: 'button-device', src: `${P}button-device-1.webp`, focus: [0.16, 0.17, 0.98, 0.82] },
    { slug: 'car-body-detail', src: `${P}car-body-detail-1.webp`, focus: [0.28, 0.42, 0.75, 0.66] },
  ],
  'Motion a simulace': [
    { slug: 'pyrofx', src: `${P}pyrofx-2.webp`, focus: [0.03, 0.44, 0.99, 1] },
    { slug: 'cards-tuck-out', src: `${P}cards-tuck-out-1.webp`, focus: [0.2, 0.27, 0.78, 0.77] },
    { slug: 'boiling-water', src: `${P}boiling-water-1.webp`, focus: [0.2, 0.03, 0.8, 0.95] },
    // poslední: stejný obrázek je i na videu v ukázce
    { slug: 'custom-cloth-solver', src: `${P}custom-cloth-solver-1.webp`, focus: [0.11, 0.06, 0.88, 0.86] },
  ],
  'Postavy a světy': [
    { slug: 'anim-retargeting-rigging-skinning', src: `${P}anim-retargeting-rigging-skinning-1.webp`, focus: [0.33, 0, 0.85, 0.97] },
    { slug: 'snow-master-material', src: `${P}snow-master-material-2.webp`, focus: [0.2, 0, 0.8, 1] },
    // soubor má nahoře bílý pruh
    { slug: 'lilith-sculpting', src: `${P}lilith-sculpting-1.webp`, focus: [0.12, 0.36, 0.88, 1], trim: 0.055 },
    { slug: 'cartoony', src: `${P}cartoony-1.webp`, focus: [0.06, 0.03, 0.96, 0.9] },
  ],
  Grafika: [
    { slug: 'geo-nodes-booleans', src: `${P}geo-nodes-booleans-3.webp`, focus: [0.36, 0.28, 0.64, 0.72] },
    { slug: 'uv-manipulation', src: `${P}uv-manipulation-1.webp`, focus: [0.34, 0.3, 0.65, 0.7] },
    {
      slug: 'cosmetic-bottles',
      src: `${P}cosmetic-bottles-1.webp`,
      focus: [0.37, 0.33, 0.62, 0.79],
      label: { cs: 'Etikety lahviček', en: 'Bottle labels' },
    },
  ],
};

export interface ServiceSample {
  slug: string;
  /** detail projektu */
  href: Bi;
  title: Bi;
  /** neoficiální studie a koncepty to říkají hned u obrázku */
  note: Bi | null;
  /** skutečné rozměry souboru v bodech */
  img: { src: string; w: number; h: number };
  small: { src: string; w: number } | null;
  alt: Bi;
  /** barva pod obrázkem (než se načte, a pod průhledným pozadím) */
  fill: string;
  /** poměr stran obrázku bez pruhu nahoře */
  ratio: number;
  /** nejužší a nejširší výřez, ve kterém je ještě celé to podstatné */
  lo: number;
  hi: number;
  /** object-position, se kterým to podstatné zůstane ve výřezu */
  pos: string;
  trim: number;
}

/** Povolený rozsah výřezu (object-fit: cover) a jeho poloha. */
function crop(w: number, h: number, [l, top, r, bottom]: Box, trim: number) {
  const ratio = w / (h * (1 - trim));
  const [t, b] = [top, bottom].map((y) => Math.max(0, (y - trim) / (1 - trim)));
  // tahle poloha drží podstatnou část uvnitř výřezu při každé povolené velikosti
  const at = (from: number, size: number) => (size < 1 ? `${((from / (1 - size)) * 100).toFixed(1)}%` : '50%');
  return {
    ratio,
    lo: ratio * (r - l),
    // s pruhem nahoře se svisle neořezává, ukázal by se
    hi: trim ? ratio : ratio / (b - t),
    pos: `${at(l, r - l)} ${trim ? '100%' : at(t, b - t)}`,
  };
}

/** Ukázky každé oblasti ve stejném pořadí jako SERVICES. */
export async function getServiceSamples(): Promise<ServiceSample[][]> {
  const pairs = new Map((await getProjectPairs()).map((p) => [projectSlug(p.cs), p]));
  const names = SERVICES.map((s) => s.title.cs);
  const unknown = Object.keys(SAMPLES).filter((n) => !names.includes(n));
  if (unknown.length) throw new Error(`Ukázky: oblast „${unknown.join(', ')}“ není v SERVICES (src/lib/home.ts)`);

  const resolve = async (name: string, ref: SampleRef): Promise<ServiceSample> => {
    const where = `Ukázky, ${name}: ${ref.slug}`;
    const pair = pairs.get(ref.slug);
    if (!pair) throw new Error(`${where} není mezi zveřejněnými projekty`);
    const color = WORK_COLORS[ref.slug];
    if (!color) throw new Error(`${where} nemá barvu ve src/lib/work-colors.ts`);
    const alt: Bi = { cs: imageAlt(pair.cs, ref.src), en: imageAlt(pair.en, ref.src) };
    if (!alt.cs || !alt.en) throw new Error(`${where} nemá v textech projektu obrázek ${ref.src} s popisem`);
    const size = async (src: string) => {
      try {
        return await imageSize(src);
      } catch (e) {
        throw new Error(`${where}: nejde přečíst obrázek ${src}`, { cause: e });
      }
    };

    const d = pair.cs.data;
    const { w, h } = await size(ref.src);
    const smallSrc = d.thumbnail === ref.src ? d.thumbnailSmall : d.gallery.find((g) => g.src === ref.src)?.thumb;
    const small = smallSrc ? { src: smallSrc, w: (await size(smallSrc)).w } : null;
    // kratší znění z úvodní stránky, jinak upozornění z textů projektu
    const own = d.note ? { cs: d.note, en: pair.en.data.note || d.note } : null;
    const trim = ref.trim ?? 0;
    return {
      slug: ref.slug,
      href: biPath(`/projects/${ref.slug}/`),
      title: ref.label ?? { cs: d.title, en: pair.en.data.title },
      note: HOME_WORKS.find((x) => x.slug === ref.slug)?.note ?? own,
      img: { src: ref.src, w, h },
      small: small && small.w < w ? small : null,
      alt,
      fill: color.bg,
      trim,
      ...crop(w, h, ref.focus, trim),
    };
  };

  return Promise.all(
    names.map((name) => {
      const refs = SAMPLES[name] ?? [];
      if (refs.length < MIN_SAMPLES) throw new Error(`Ukázky: oblast „${name}“ jich má ${refs.length}, potřebuje aspoň ${MIN_SAMPLES}`);
      return Promise.all(refs.map((ref) => resolve(name, ref)));
    }),
  );
}
