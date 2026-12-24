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
  'site.title': 'Martin Luskač – 3D, motion a grafika pro značky a hry',
  'site.description':
    'Martin Luskač – 3D, motion a grafika pro značky a hry. Produktové rendery, animace, postavy a prostředí. Volný pro agentury, grafická i herní studia, Jižní Morava / Brno, nejraději na dálku.',
  'nav.label': 'Hlavní navigace',
  'nav.home': 'Úvod',
  'nav.profile': 'Profil',
  'nav.work': 'Práce',
  'nav.projects': 'Všechny projekty',
  'nav.lab': 'Lab',
  'nav.ezdraft': 'EZDraft',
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
  'hero.focusLead': 'Dělám',
  'hero.focusPause': 'Pozastavit střídání slov',
  'hero.focusPlay': 'Pustit střídání slov',
  'hero.title': '3D, motion a grafika pro značky a hry',
  'hero.availability': 'Volný pro agentury, grafická i herní studia · Jižní Morava / Brno · nejraději na dálku',
  'hero.work': 'Prohlédnout práce',
  'hero.scroll': 'Posuňte dolů',
  'hero.twinAlt': 'Hlava Martina Luskače jako digitální dvojník: 3D render MetaHumana podle vlastního skenu, ne fotografie',

  'profile.label': 'Profil',
  'profile.more': 'Dovednosti a zkušenosti',

  'reel.label': 'Ukázka',
  'reel.title': 'Bota z bublin',
  'reel.play': 'Přehrát video',
  'reel.caption': 'Bota z bublin: animace v Blenderu s vlastní simulací, ve které se barva šíří dotykem.',
  'reel.frameTitle': 'Video: Bota z bublin – animace',
  'reel.consent': 'Video se načte z YouTube až po kliknutí.',

  'work.label': 'Vybrané práce',
  'work.title': 'Produkty, motion a celé světy',
  'work.all': 'Všechny projekty',
  'work.open': 'Otevřít projekt',

  'agents.title': 'Řídím i provoz AI agentů',
  'agents.text':
    'Navrhuju si vlastní nástroje a AI agenti je programují. Já určuju směr, zkouším výsledek a zastavím ho, když nesedí. Tak vzniká EZDraft, editor scénářů pro film a hry.',
  'agents.noAi': 'Všechny 3D práce na tomhle webu jsou bez AI.',
  'agents.link': 'Jak vzniká EZDraft',

  'feature.label': 'Dovednosti',
  'feature.title': 'Co pro vás udělám',
  'feature.text': 'U každé oblasti je práce, na které to uvidíte.',
  'feature.proof': 'Ukázky',
  'feature.sceneLabel': 'Dekorativní 3D objekt',
  'feature.experience': 'Zkušenosti',

  'contact.label': 'Kontakt',
  'contact.title': 'Hledáte někoho na 3D, motion nebo grafiku?',
  'contact.cta': 'Napsat e-mail',
  'contact.marquee': 'Napište mi',
  'contact.cv': 'Stáhnout CV',

  'coop.label': 'Spolupráce',
  'coop.title': 'Úvazek i zakázky',
  'coop.form': 'Forma',
  'coop.formText': 'Plný i částečný úvazek, zakázky na IČO.',
  'coop.place': 'Místo',
  'coop.placeText': 'Nejraději na dálku, případně Brno a okolí.',
  'coop.start': 'Nástup',
  'coop.startText': 'Do zaměstnání po dvouměsíční výpovědní lhůtě, zakázky na domluvě.',
  'contact.sceneLabel': 'Dekorativní 3D scéna s plovoucími tvary, které reagují na kurzor',

  'footer.email': 'E-mail',
  'footer.social': 'Sítě',
  'footer.nav': 'Stránky',
  'footer.top': 'Nahoru',
  'footer.made': 'Web navrhuju a řídím já, programují ho AI agenti.',
  'footer.source': 'Zdrojový kód',
  'footer.newTab': '(otevře se v nové kartě)',

  'projects.title': 'Projekty',
  'projects.intro': 'Produktové rendery, simulace, postavy, prostředí a typografie.',
  'projects.count': 'Počet projektů',
  'projects.groups': 'Skupiny prací',
  'projects.all': 'Vše',
  'projects.pipeline': 'Další věci pro hry v Labu',
  'group.brands': 'Značky a reklama',
  'group.games': 'Hry a real-time',
  'projects.labTitle': 'Cvičení, techniky a nástroje',
  'projects.labText': 'Menší věci, na kterých zkouším nové postupy, a vlastní nástroje.',
  'projects.labLink': 'Otevřít Lab',

  'lab.title': 'Lab',
  'lab.intro': 'Cvičení, techniky a nástroje. Všechno jsou vlastní projekty.',
  'lab.studies': 'Cvičení a techniky',
  'lab.tools': 'Nástroje',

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
  'discipline.typography': 'Typografie',

  'project.back': 'Zpět na práce',
  'project.backLab': 'Zpět do Labu',
  'project.own': 'Vlastní projekt',
  'project.client': 'Zakázka',
  'project.did': 'Co jsem dělal',
  'project.how': 'Jak',
  'project.tech': 'Technický postup',
  'project.gallery': 'Galerie',
  'project.steps': 'Krok za krokem',
  'project.video': 'Video',
  'project.videos': 'Videa',
  'project.videoTitle': 'Video k projektu',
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
  'site.title': 'Martin Luskač – 3D, motion and graphics for brands and games',
  'site.description':
    'Martin Luskač – 3D, motion and graphics for brands and games. Product renders, animation, characters and environments. Available to agencies, design and game studios, South Moravia / Brno, preferably remote.',
  'nav.label': 'Main navigation',
  'nav.home': 'Home',
  'nav.profile': 'Profile',
  'nav.work': 'Work',
  'nav.projects': 'All projects',
  'nav.lab': 'Lab',
  'nav.ezdraft': 'EZDraft',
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
  'hero.focusLead': 'I make',
  'hero.focusPause': 'Pause the changing words',
  'hero.focusPlay': 'Play the changing words',
  'hero.title': '3D, motion and graphics for brands and games',
  'hero.availability': 'Available to agencies, design and game studios · South Moravia / Brno · preferably remote',
  'hero.work': 'See the work',
  'hero.scroll': 'Scroll down',
  'hero.twinAlt': 'The head of Martin Luskač as a digital double: a 3D render of a MetaHuman based on Martin’s own scan, not a photograph',

  'profile.label': 'Profile',
  'profile.more': 'Skills and experience',

  'reel.label': 'Showcase',
  'reel.title': 'Bubble shoe',
  'reel.play': 'Play video',
  'reel.caption': 'Bubble shoe: a Blender animation with my own simulation, where colour spreads by touch.',
  'reel.frameTitle': 'Video: Bubble shoe – animation',
  'reel.consent': 'The video loads from YouTube only after you click.',

  'work.label': 'Selected work',
  'work.title': 'Products, motion and whole worlds',
  'work.all': 'All projects',
  'work.open': 'Open project',

  'agents.title': 'I direct AI agents, too',
  'agents.text':
    'I design my own tools and AI agents program them. I set the direction, test the result and stop it when something is off. That is how EZDraft, a script editor for film and games, is being made.',
  'agents.noAi': 'All the 3D work on this website is made without AI.',
  'agents.link': 'How EZDraft is made',

  'feature.label': 'Skills',
  'feature.title': 'What I can do for you',
  'feature.text': 'Each area comes with work that shows it.',
  'feature.proof': 'See it in',
  'feature.sceneLabel': 'Decorative 3D object',
  'feature.experience': 'Experience',

  'contact.label': 'Contact',
  'contact.title': 'Looking for someone for 3D, motion or graphics?',
  'contact.cta': 'Send an e-mail',
  'contact.marquee': 'Get in touch',
  'contact.cv': 'Download CV',

  'coop.label': 'Working together',
  'coop.title': 'Employment or freelance',
  'coop.form': 'Form',
  'coop.formText': 'Full-time, part-time or freelance projects (Czech business ID).',
  'coop.place': 'Place',
  'coop.placeText': 'Preferably remote, or Brno and the surrounding area.',
  'coop.start': 'Start',
  'coop.startText': 'Employment after a two-month notice period, freelance projects by agreement.',
  'contact.sceneLabel': 'Decorative 3D scene with floating shapes that react to the cursor',

  'footer.email': 'E-mail',
  'footer.social': 'Elsewhere',
  'footer.nav': 'Pages',
  'footer.top': 'Back to top',
  'footer.made': 'I design and direct this website, AI agents program it.',
  'footer.source': 'Source code',
  'footer.newTab': '(opens in a new tab)',

  'projects.title': 'Projects',
  'projects.intro': 'Product renders, simulations, characters, environments and typography.',
  'projects.count': 'Number of projects',
  'projects.groups': 'Groups of work',
  'projects.all': 'All',
  'projects.pipeline': 'More for games in the Lab',
  'group.brands': 'Brands and advertising',
  'group.games': 'Games and real-time',
  'projects.labTitle': 'Exercises, techniques and tools',
  'projects.labText': 'Smaller pieces where I try out new techniques, and my own tools.',
  'projects.labLink': 'Open the Lab',

  'lab.title': 'Lab',
  'lab.intro': 'Exercises, techniques and tools. All of them are my own projects.',
  'lab.studies': 'Exercises and techniques',
  'lab.tools': 'Tools',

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
  'discipline.typography': 'Typography',

  'project.back': 'Back to work',
  'project.backLab': 'Back to the Lab',
  'project.own': 'Personal project',
  'project.client': 'Client project',
  'project.did': 'What I did',
  'project.how': 'How',
  'project.tech': 'Technical breakdown',
  'project.gallery': 'Gallery',
  'project.steps': 'Step by step',
  'project.video': 'Video',
  'project.videos': 'Videos',
  'project.videoTitle': 'Project video',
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

/** Skupiny prací – klíče musí odpovídat `group.*` ve slovníku. */
export const projectGroups = ['brands', 'games'] as const;
export type ProjectGroup = (typeof projectGroups)[number];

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
  'typography',
] as const;
export type ProjectDiscipline = (typeof projectDisciplines)[number];
