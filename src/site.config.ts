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
  /** Vybrané práce na úvodní stránce (slugy projektů, v tomto pořadí). */
  featured: [
    'pcg-foliage',
    'metahuman-niagara-set-dressing',
    'custom-cloth-solver',
    'snow-master-material',
    'metahuman-likeness',
    'pyrofx',
  ],
};
