/**
 * Slovník textů rozhraní. Každý klíč musí existovat v obou jazycích
 * (TypeScript to hlídá přes typ `UiKey`).
 */
export const languages = {
  cs: 'Čeština',
  en: 'English',
} as const;

export type Lang = keyof typeof languages;
export const defaultLang: Lang = 'cs';

const cs = {
  'site.title': 'Martin Luskač — portfolio',
  'site.description':
    'Martin Luskač – designér & marketingový specialista. 2D a 3D grafika, video postprodukce a motion design.',
  'nav.label': 'Hlavní navigace',
  'nav.home': 'Úvod',
  'nav.profile': 'Profil',
  'nav.work': 'Práce',
  'nav.projects': 'Všechny projekty',
  'nav.skills': 'Dovednosti',
  'nav.contact': 'Kontakt',
  'nav.skip': 'Přeskočit na obsah',
  'nav.menu': 'Menu',
  'nav.close': 'Zavřít',
  'nav.homeLink': 'Martin Luskač – na úvod',
  'nav.talk': 'Napište mi',
  'lang.switch': 'Switch to English',
  'lang.label': 'Jazyk – angličtina (English)',

  'hero.kicker': 'Portfolio',
  'hero.name': 'Martin Luskač',
  'hero.title': 'Designér & marketingový specialista',
  'hero.scroll': 'Posuňte dolů',
  'hero.sceneLabel': 'Dekorativní 3D scéna s plovoucími tvary, které reagují na kurzor',

  'profile.label': 'Profil',
  'profile.more': 'Dovednosti a zkušenosti',

  'reel.label': 'Ukázka',
  'reel.title': 'Custom Cloth solver',
  'reel.play': 'Přehrát video',
  'reel.caption': 'Simulace v Blenderu: vlastní cloth solver v Simulation zone.',
  'reel.frameTitle': 'Video: Custom Cloth solver – animace',
  'reel.consent': 'Video se načte z YouTube až po kliknutí.',

  'work.label': 'Vybrané práce',
  'work.title': 'Unreal Engine, Blender a vlastní nástroje',
  'work.all': 'Všechny projekty',
  'work.open': 'Otevřít projekt',

  'feature.label': 'Dovednosti',
  'feature.title': 'Od skici po finální render',
  'feature.text':
    'Spojuji kreativní myšlení s technickým přístupem a mimořádně rychle se učím nový software.',
  'feature.sceneLabel': 'Dekorativní 3D objekt',
  'feature.experience': 'Zkušenosti',

  'contact.label': 'Kontakt',
  'contact.title': 'Máte projekt? Pojďme ho udělat spolu.',
  'contact.cta': 'Napsat e-mail',
  'contact.marquee': 'Napište mi',
  'contact.sceneLabel': 'Dekorativní 3D objekt u výzvy ke kontaktu',

  'footer.email': 'E-mail',
  'footer.social': 'Sítě',
  'footer.nav': 'Stránky',
  'footer.top': 'Nahoru',
  'footer.made': 'Postaveno s Astro a three.js.',
  'footer.source': 'Zdrojový kód',
  'footer.newTab': '(otevře se v nové kartě)',

  'projects.title': 'Projekty',
  'projects.intro': 'Projekty v Unreal Engine a Blenderu a vlastní nástroje.',
  'projects.count': 'Počet projektů',

  'type.unreal': 'Unreal Engine',
  'type.blender': 'Blender',
  'type.tools': 'Nástroje',

  'discipline.procedural': 'Procedurální',
  'discipline.simulation': 'Simulace',
  'discipline.shading': 'Shading a materiály',
  'discipline.characters': 'Postavy',
  'discipline.environments': 'Prostředí',
  'discipline.product': 'Produktová vizualizace',
  'discipline.modelling': 'Modelování',
  'discipline.sculpting': 'Sculpting',

  'project.back': 'Zpět na práce',
  'project.gallery': 'Galerie',
  'project.video': 'Video',
  'project.videos': 'Videa',
  'project.videoTitle': 'Video k projektu',
  'project.about': 'O projektu',
  'project.tools': 'Nástroje',
  'project.links': 'Odkazy',
  'project.date': 'Datum',
  'project.type': 'Typ',
  'project.disciplines': 'Disciplína',
  'project.next': 'Další projekt',

  'notFound.title': 'Stránka nenalezena',
  'notFound.text': 'Tahle stránka neexistuje nebo byla přesunuta.',
  'notFound.home': 'Zpět na úvod',

  'date.locale': 'cs-CZ',
} as const;

export type UiKey = keyof typeof cs;

const en: Record<UiKey, string> = {
  'site.title': 'Martin Luskač — portfolio',
  'site.description':
    'Martin Luskač – designer & marketing specialist. 2D and 3D graphics, video post-production and motion design.',
  'nav.label': 'Main navigation',
  'nav.home': 'Home',
  'nav.profile': 'Profile',
  'nav.work': 'Work',
  'nav.projects': 'All projects',
  'nav.skills': 'Skills',
  'nav.contact': 'Contact',
  'nav.skip': 'Skip to content',
  'nav.menu': 'Menu',
  'nav.close': 'Close',
  'nav.homeLink': 'Martin Luskač – home',
  'nav.talk': 'Get in touch',
  'lang.switch': 'Přepnout do češtiny',
  'lang.label': 'Language – English',

  'hero.kicker': 'Portfolio',
  'hero.name': 'Martin Luskač',
  'hero.title': 'Designer & Marketing Specialist',
  'hero.scroll': 'Scroll down',
  'hero.sceneLabel': 'Decorative 3D scene with floating shapes that react to the cursor',

  'profile.label': 'Profile',
  'profile.more': 'Skills and experience',

  'reel.label': 'Showcase',
  'reel.title': 'Custom Cloth solver',
  'reel.play': 'Play video',
  'reel.caption': 'A Blender simulation: a custom cloth solver in a Simulation Zone.',
  'reel.frameTitle': 'Video: Custom Cloth solver – animation',
  'reel.consent': 'The video loads from YouTube only after you click.',

  'work.label': 'Selected work',
  'work.title': 'Unreal Engine, Blender and my own tools',
  'work.all': 'All projects',
  'work.open': 'Open project',

  'feature.label': 'Skills',
  'feature.title': 'From sketch to final render',
  'feature.text':
    'I combine creative thinking with a technical approach and pick up new software exceptionally fast.',
  'feature.sceneLabel': 'Decorative 3D object',
  'feature.experience': 'Experience',

  'contact.label': 'Contact',
  'contact.title': 'Got a project? Let’s make it together.',
  'contact.cta': 'Send an e-mail',
  'contact.marquee': 'Get in touch',
  'contact.sceneLabel': 'Decorative 3D object next to the contact call to action',

  'footer.email': 'E-mail',
  'footer.social': 'Elsewhere',
  'footer.nav': 'Pages',
  'footer.top': 'Back to top',
  'footer.made': 'Built with Astro and three.js.',
  'footer.source': 'Source code',
  'footer.newTab': '(opens in a new tab)',

  'projects.title': 'Projects',
  'projects.intro': 'Projects in Unreal Engine and Blender, plus my own tools.',
  'projects.count': 'Number of projects',

  'type.unreal': 'Unreal Engine',
  'type.blender': 'Blender',
  'type.tools': 'Tools',

  'discipline.procedural': 'Procedural',
  'discipline.simulation': 'Simulation',
  'discipline.shading': 'Shading & materials',
  'discipline.characters': 'Characters',
  'discipline.environments': 'Environments',
  'discipline.product': 'Product visualization',
  'discipline.modelling': 'Modelling',
  'discipline.sculpting': 'Sculpting',

  'project.back': 'Back to work',
  'project.gallery': 'Gallery',
  'project.video': 'Video',
  'project.videos': 'Videos',
  'project.videoTitle': 'Project video',
  'project.about': 'About the project',
  'project.tools': 'Tools',
  'project.links': 'Links',
  'project.date': 'Date',
  'project.type': 'Type',
  'project.disciplines': 'Discipline',
  'project.next': 'Next project',

  'notFound.title': 'Page not found',
  'notFound.text': 'This page does not exist or has moved.',
  'notFound.home': 'Back home',

  'date.locale': 'en-GB',
};

export const ui: Record<Lang, Record<UiKey, string>> = { cs, en };

/** Typy projektů – klíče musí odpovídat `type.*` ve slovníku a schématu obsahu. */
export const projectTypes = ['unreal', 'blender', 'tools'] as const;
export type ProjectType = (typeof projectTypes)[number];

/** Disciplíny – klíče musí odpovídat `discipline.*` ve slovníku a schématu obsahu. */
export const projectDisciplines = [
  'procedural',
  'simulation',
  'shading',
  'characters',
  'environments',
  'product',
  'modelling',
  'sculpting',
] as const;
export type ProjectDiscipline = (typeof projectDisciplines)[number];
