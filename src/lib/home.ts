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

/** zleva, shora, zprava, zdola */
type Box = [number, number, number, number];

export interface HomeWork {
  slug: string;
  /** full = přes celou šířku, half = polovina dvojice (dvě za sebou); výšku celé obrazovky mají obě */
  layout: 'full' | 'half';
  text: Bi;
  /** neoficiální studie a koncepty to musí říct hned tady */
  note?: Bi;
  img: Img;
  /** jiný obrázek na telefonu (do 40 rem) */
  phone?: Img;
  /** popis obrázku; bez něj se vezme z textů projektu podle souboru */
  alt?: Bi;
  /**
   * To podstatné z obrázku: zleva, shora, zprava, zdola (podíly šířky a výšky souboru). Obrázek vyplní
   * svou plochu, ale nikdy se nezvětší tak, aby se tahle část uřízla nebo se dostala pod text.
   */
  focus: Box;
  phoneFocus?: Box;
  /** kolik z šířky souboru po každé straně neukazovat (černé pruhy v souboru) */
  cut?: number;
  /** full na počítači: o kolik % šířky zajede název do obrázku a kde (% výšky) končí měkký horní okraj */
  lap?: number;
  fade?: number;
  /** full na počítači: text je v půlce výšky, dole je obrázek světlý */
  middle?: boolean;
  /** obrázek má jednolité pozadí v barvě práce: text pod sebou nepotřebuje ztmavení */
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
    focus: [0.43, 0.1, 0.57, 0.83],
    phoneFocus: [0.37, 0.33, 0.62, 0.79],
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
    focus: [0.35, 0.16, 0.83, 0.98],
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
    focus: [0.16, 0.17, 0.98, 0.82],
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
    focus: [0.28, 0.42, 0.75, 0.66],
  },
  {
    slug: 'cat',
    layout: 'full',
    text: {
      cs: 'Paprsky vysílám z plochy uvnitř vlastního modelu a ony se přizpůsobí jeho tvaru.',
      en: 'I cast rays from a plane inside my own model and they adapt to its shape.',
    },
    img: { src: `${P}cat-3.webp`, w: 637, h: 637 },
    focus: [0.1, 0.13, 0.88, 0.73],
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
    focus: [0.36, 0.06, 0.8, 0.98],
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
    focus: [0.32, 0.1, 0.67, 0.95],
    cut: 0.217,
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
    focus: [0.3, 0.3, 0.5, 0.55],
  },
  {
    slug: 'pcg-foliage',
    layout: 'full',
    text: {
      cs: 'Vegetaci rozmisťují pravidla: kameny si drží volné místo a houby rostou jen u určitých rostlin.',
      en: 'Rules place the vegetation: rocks keep their space clear and mushrooms grow only near certain plants.',
    },
    img: { src: `${P}pcg-foliage-1.webp`, w: 987, h: 646 },
    focus: [0.45, 0.3, 0.55, 0.4],
    lap: 3,
    fade: 18,
  },
];

/** Část „Co dělám“: oblast, práce, jejíž barvy má plocha (work-colors.ts), nástroje a práce, na kterých je vidět. */
export const SERVICES: { title: Bi; color: string; tools: string; work: { slug: string; label?: Bi }[] }[] = [
  {
    title: { cs: 'Produktové rendery', en: 'Product renders' },
    color: 'cosmetic-bottles',
    tools: 'Blender, Substance Painter',
    work: [{ slug: 'cosmetic-bottles' }, { slug: 'button-device' }],
  },
  {
    title: { cs: 'Motion a simulace', en: 'Motion and simulation' },
    color: 'cloth',
    tools: 'Geometry Nodes, After Effects, Premiere Pro, DaVinci Resolve',
    work: [{ slug: 'custom-cloth-solver' }, { slug: 'cloth' }],
  },
  {
    title: { cs: 'Postavy a světy', en: 'Characters and worlds' },
    color: 'pcg-foliage',
    tools: 'Unreal Engine 5, MetaHuman, Marvelous Designer, Niagara',
    work: [{ slug: 'metahuman-marvelous-substance' }, { slug: 'pcg-foliage' }],
  },
  {
    title: { cs: 'Grafika', en: 'Graphics' },
    color: 'geo-nodes-booleans',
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
