/**
 * Základní údaje o webu, e-mail a GitHub. Upravte zde.
 * Další sítě (YouTube, Instagram…) jsou v `src/content/site/contact.yml`.
 */
export const site = {
  /** Jméno v liště, patičce a titulcích. */
  name: 'Martin Luskač',
  email: 'm.luskac.95@gmail.com',
  github: 'https://github.com/micin360',
  repo: 'https://github.com/micin360/portfolio2',
  /** Video na místě pro showreel (načte se z YouTube až po kliknutí). */
  reel: {
    url: 'https://youtu.be/o-Oj_g36Y68',
    poster: '/images/projects/custom-cloth-solver-1.webp',
    project: 'custom-cloth-solver',
  },
  /**
   * Hlavní práce (slugy projektů): na /projects/ všechny v tomto pořadí, rozdělené podle pole
   * `group` v souboru projektu. Ostatní projekty jsou automaticky na /lab/.
   */
  work: [
    // Značky a reklama
    'cosmetic-bottles',
    'custom-cloth-solver',
    'button-device',
    'cat',
    'cloth',
    'car-body-detail',
    'geo-nodes-booleans',
    'uv-manipulation',
    // Hry a real-time
    'metahuman-marvelous-substance',
    'metahuman-niagara-set-dressing',
    'pcg-foliage',
    'metahuman-likeness',
  ],
  /**
   * Zaměření, která se v úvodu stále dokola střídají za slovem „Dělám“ / „I make“ (`hero.focusLead`
   * ve slovníku). Pořadí i počet jdou měnit; časy jsou v src/scripts/focus-run.ts.
   */
  focus: [
    { cs: 'produktové rendery', en: 'product renders' },
    { cs: 'postavy do her', en: 'game characters' },
    { cs: 'reklamní animace', en: 'ad animations' },
    { cs: 'herní světy', en: 'game worlds' },
    { cs: 'grafiku pro značky', en: 'brand graphics' },
  ],
  /** Tlačítko „Stáhnout CV“ (src/components/CvLink.astro). PDF tiskne scripts/build-cv.mjs v CI i při nasazení. */
  cv: true as boolean,

  /**
   * Označená místa pro chybějící mezikroky (`missingStep` v projektech) na detailu práce.
   * false = nejsou ani v HTML a pole slouží jen jako seznam toho, co chybí.
   */
  missingSteps: false as boolean,
};
