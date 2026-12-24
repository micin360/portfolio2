/**
 * Obsah úvodní stránky, který není v textech projektů: výběr a pořadí prací, jedna věta ke každé,
 * obrázek a jeho výřez, a řádky části „Co dělám“. Barvy prací jsou ve work-colors.ts.
 */
import type { Bi } from '../i18n/bi';

interface Img {
  src: string;
  w: number;
  h: number;
}

export interface HomeWork {
  slug: string;
  /** full = přes celou obrazovku, half = polovina dvojice (dvě za sebou) */
  layout: 'full' | 'half';
  text: Bi;
  /** neoficiální studie a koncepty to musí říct hned tady */
  note?: Bi;
  img: Img;
  /** jiný obrázek na telefonu (do 40 rem) */
  phone?: Img;
  /** popis obrázku; bez něj se vezme z textů projektu podle souboru */
  alt?: Bi;
  /** poměr stran na telefonu, u dvojice všude (výchozí 1) */
  ratio?: string;
  /** výřez (object-position), aby zůstalo vidět to podstatné */
  pos?: string;
  /** full na počítači: nejmenší poměr stran obrázku (šířka : výška) */
  wide?: number;
  /** full na počítači: o kolik % šířky zajede název do obrázku a kde (% výšky) končí měkký horní okraj */
  lap?: number;
  fade?: number;
  /** full na počítači: text je v půlce výšky, dole je obrázek světlý */
  middle?: boolean;
  /** obrázek s jednolitým pozadím v barvě práce: na počítači stojí celý vpravo */
  cutout?: boolean;
  /** velmi tmavý render se zesvětlí stejně jako v úvodu */
  brighten?: boolean;
}

const P = '/images/projects/';

export const HOME_WORKS: HomeWork[] = [
  {
    slug: 'cosmetic-bottles',
    layout: 'full',
    text: {
      cs: 'Vymodeloval jsem obě lahvičky, navrhl k nim etikety a nasvítil scény.',
      en: 'I modelled both bottles, designed the labels for them and lit the scenes.',
    },
    note: {
      cs: 'Modrá lahvička je neoficiální koncept inspirovaný skladbou od kapely CHVRCHES.',
      en: 'The blue bottle is an unofficial concept inspired by a song by the band CHVRCHES.',
    },
    img: { src: `${P}cosmetic-bottles-2.webp`, w: 1385, h: 779 },
    phone: { src: `${P}cosmetic-bottles-1.webp`, w: 432, h: 770 },
    alt: { cs: 'Render kosmetické lahvičky na podstavci', en: 'A render of a cosmetic bottle on a pedestal' },
    pos: '50% 61%',
    wide: 1.92,
    lap: 2,
    fade: 10,
    middle: true,
  },
  {
    slug: 'metahuman-marvelous-substance',
    layout: 'full',
    text: {
      cs: 'Oblečení jsem složil ze střihů, detaily vysochal a kuši narigoval.',
      en: 'I put the outfit together from patterns, sculpted the details and rigged the crossbow.',
    },
    img: { src: `${P}metahuman-marvelous-substance-1.webp`, w: 1385, h: 776 },
    pos: '70% 50%',
    wide: 1.785,
    lap: 3.4,
    fade: 15,
  },
  {
    slug: 'button-device',
    layout: 'half',
    text: {
      cs: 'Syntezátor jsem vymodeloval podle skutečného výrobku a nasvítil ho z boku.',
      en: 'I modelled the synthesizer after the real product and lit it from the side.',
    },
    note: {
      cs: 'Neoficiální studie, bez spojení se značkou Teenage Engineering.',
      en: 'An unofficial study with no connection to the Teenage Engineering brand.',
    },
    img: { src: `${P}button-device-1.webp`, w: 611, h: 1086 },
    ratio: '4 / 5',
    pos: '50% 49%',
  },
  {
    slug: 'car-body-detail',
    layout: 'half',
    text: {
      cs: 'Vymodeloval jsem jen kus karoserie a ostrou nechal jen část její hrany.',
      en: 'I modelled only a piece of the bodywork and kept only part of its edge sharp.',
    },
    note: {
      cs: 'Neoficiální studie, bez spojení se značkou Porsche.',
      en: 'An unofficial study with no connection to the Porsche brand.',
    },
    img: { src: `${P}car-body-detail-1.webp`, w: 663, h: 1178 },
    ratio: '4 / 5',
  },
  {
    slug: 'cat',
    layout: 'full',
    text: {
      cs: 'Paprsky vysílám z plochy uvnitř vlastního modelu a ony se přizpůsobí jeho tvaru.',
      en: 'I cast rays from a plane inside my own model and they adapt to its shape.',
    },
    img: { src: `${P}cat-3.webp`, w: 637, h: 637 },
    wide: 2.05,
    cutout: true,
  },
  {
    slug: 'metahuman-niagara-set-dressing',
    layout: 'full',
    text: {
      cs: 'Postavu jsem zasadil do noční scény, oheň a kouř jsou efekty z Niagary.',
      en: 'I placed the character in a night scene, the fire and smoke are Niagara effects.',
    },
    img: { src: `${P}metahuman-niagara-set-dressing-2.webp`, w: 1382, h: 780 },
    pos: '78% 50%',
    wide: 1.772,
    lap: 1.2,
    fade: 6,
  },
  {
    slug: 'metahuman-likeness',
    layout: 'half',
    text: {
      cs: 'Naskenoval jsem se, sken vyčistil a v MetaHumanu z něj vytvořil postavu.',
      en: 'I scanned myself, cleaned the scan up and turned it into a character in MetaHuman.',
    },
    img: { src: `${P}metahuman-likeness-1.webp`, w: 1385, h: 779 },
    // soubor má po stranách černé pruhy, tenhle poměr je odřízne
    ratio: '19 / 20',
    brighten: true,
  },
  {
    slug: 'cloth',
    layout: 'half',
    text: {
      cs: 'Červené pruhy jsou látka, kterou jsem v simulaci nechal rozvlnit silami.',
      en: 'The red strips are cloth that I set in motion with forces in a simulation.',
    },
    img: { src: `${P}cloth-1.webp`, w: 1385, h: 776 },
    ratio: '19 / 20',
  },
  {
    slug: 'pcg-foliage',
    layout: 'full',
    text: {
      cs: 'Vegetaci rozmisťují pravidla: kameny si drží volné místo a houby rostou jen u určitých rostlin.',
      en: 'Rules place the vegetation: rocks keep their space clear and mushrooms grow only near certain plants.',
    },
    img: { src: `${P}pcg-foliage-1.webp`, w: 987, h: 646 },
    wide: 1.778,
    lap: 3,
    fade: 18,
  },
];

/** Část „Co dělám“: oblast, nástroje a práce, na kterých je vidět. */
export const SERVICES: { title: Bi; tools: string; work: { slug: string; label?: Bi }[] }[] = [
  {
    title: { cs: 'Produktové rendery', en: 'Product renders' },
    tools: 'Blender, Substance Painter',
    work: [{ slug: 'cosmetic-bottles' }, { slug: 'button-device' }],
  },
  {
    title: { cs: 'Motion a simulace', en: 'Motion and simulation' },
    tools: 'Geometry Nodes, After Effects, Premiere Pro, DaVinci Resolve',
    work: [{ slug: 'custom-cloth-solver' }, { slug: 'cloth' }],
  },
  {
    title: { cs: 'Postavy a světy', en: 'Characters and worlds' },
    tools: 'Unreal Engine 5, MetaHuman, Marvelous Designer, Niagara',
    work: [{ slug: 'metahuman-marvelous-substance' }, { slug: 'pcg-foliage' }],
  },
  {
    title: { cs: 'Grafika', en: 'Graphics' },
    tools: 'Photoshop, Illustrator, InDesign',
    work: [{ slug: 'cosmetic-bottles', label: { cs: 'Etikety lahviček', en: 'Bottle labels' } }, { slug: 'geo-nodes-booleans' }],
  },
];

/** Zkušenosti v příběhu, od nejnovější (podrobněji jsou v src/content/about/ a v CV). */
export const EXPERIENCE: { period: Bi; text: Bi }[] = [
  {
    period: { cs: '2021 – dosud', en: '2021 – present' },
    text: { cs: 'Výpravčí, Správa železnic', en: 'Train dispatcher, Správa železnic (Czech railway infrastructure manager)' },
  },
  {
    period: { cs: '2020 – 2021', en: '2020 – 2021' },
    text: { cs: 'Volná noha, grafika, video a 3D', en: 'Freelance, graphics, video and 3D' },
  },
  {
    period: { cs: '2016 – 2020', en: '2016 – 2020' },
    text: { cs: 'Prodavač a poradce, DATART', en: 'Sales assistant and adviser, DATART' },
  },
];
