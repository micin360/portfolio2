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
  /** Video v kartě „Ukázka“ (načte se z YouTube až po kliknutí). */
  reel: {
    url: 'https://youtu.be/o-Oj_g36Y68',
    poster: '/images/projects/custom-cloth-solver-1.webp',
    project: 'custom-cloth-solver',
  },
  /**
   * Hlavní práce (slugy projektů) v tomto pořadí: na úvodní stránce prvních `homeCount`,
   * na /projects/ všechny. Ostatní projekty jsou automaticky na /lab/.
   */
  work: [
    'cosmetic-bottles',
    'custom-cloth-solver',
    'button-device',
    'metahuman-niagara-set-dressing',
    'cloth',
    'pcg-foliage',
    'car-body-detail',
    'metahuman-likeness',
    'geo-nodes-booleans',
    'uv-manipulation',
  ],
  homeCount: 6,
  /** Tlačítko „Stáhnout CV“ (src/components/CvLink.astro). PDF tiskne scripts/build-cv.mjs v CI i při nasazení. */
  cv: true as boolean,
};
