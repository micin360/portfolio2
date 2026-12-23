/**
 * „Dělám …“ v úvodu: první průchod je čistě CSS animace (HomePage.astro). Tady se jen hlídá
 * návrat: když místo zmizí z obrazovky, zůstane v něm klidný titul (.is-idle), a když se na něj
 * návštěvník vrátí, přehraje se jeden nový průchod. Žádná smyčka, žádné čtení rozvržení.
 */
const box = document.querySelector<HTMLElement>('[data-focus-run]');

if (box) {
  new IntersectionObserver((entries) => {
    if (!entries[entries.length - 1].isIntersecting) {
      box.classList.add('is-idle');
    } else if (box.classList.contains('is-idle')) {
      box.classList.add('is-replay');
      box.classList.remove('is-idle');
    }
  }).observe(box);
}

export {};
