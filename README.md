# portfolio2

Experimentální verze osobního portfolia Martina Luskače – jednostránkový „zážitkový“
web s 3D scénami, plynulým posunem a velkou typografií.

**Adresa:** https://micin360.github.io/portfolio2/ (nasazuje se pushem do `main`)
· Současný web: https://micin360.github.io/portfolio/ (repo `micin360/portfolio`, beze změny)

Obsah (profil, zkušenosti, dovednosti, projekty, obrázky, kontakty) je zkopírovaný
z `micin360/portfolio` – dvojí údržba je vědomé rozhodnutí.

## Stránky a sekce

| Adresa | Co je na ní |
| --- | --- |
| `/portfolio2/`, `/portfolio2/en/` | úvodní stránka (sekce níže) |
| `/portfolio2/projects/` | všechny projekty |
| `/portfolio2/projects/<slug>/` | detail projektu (text, videa, galerie, další projekt) |

Sekce úvodní stránky v pořadí (`src/lib/nav.ts`, komponenta `src/components/pages/HomePage.astro`):

1. **`#uvod`** – celoobrazovkový zaoblený rám s interaktivní 3D scénou (místo `hero`), jméno a titul.
2. **`#profil`** – velký typografický odstavec (profil), po úsecích se rozsvítí při posunu.
3. **`#ukazka`** – velká zaoblená karta s videem (Custom Cloth solver), při posunu se zvětší;
   YouTube se načte až po kliknutí.
4. **`#prace`** – vybrané práce jako velké karty se štítky + odkaz na všechny projekty
   (výběr v `src/site.config.ts` → `featured`).
5. **`#dovednosti`** – 3D objekt (místo `feature`) a dovednosti se zkušenostmi.
6. **`#kontakt`** – velká výzva ke kontaktu s 3D objektem (místo `outro`) a běžícím pásem.
7. Patička – e-mail, stránky, sítě (`src/content/site/contact.yml` + GitHub).

Lišta: jméno (na úvod), přepínač CZ/EN, „Napište mi“ (e-mail), Menu (celoobrazovkové
menu v `<dialog>`; bez JS odkaz na navigaci v patičce).

## 3D modely

Tři místa: `hero`, `feature`, `outro` (komponenta `src/components/ModelSlot.astro`,
scény v `src/three/`). Když v `public/models/` chybí `<slot>.glb`, vykreslí se zástupný
objekt; bez WebGL nebo bez JS zůstane statický obrázek z CSS.

**Jak model vyměnit: [docs/3d-modely.md](docs/3d-modely.md).**

Zkušebna všech tří scén: `/portfolio2/lab/3d/` (`src/pages/lab/3d.astro`, `noindex`,
není v navigaci). Bez GPU (softwarové WebGL) zůstává na webu statický obrázek; na zkušebně
jde kreslení vynutit adresou `?3d=software`.

## Jazyky

Čeština (výchozí, bez prefixu) a angličtina (`/en/`). Každá stránka nese oba texty
(`<T>`, bloky `data-l`); jazyk se přepíná na místě bez načtení stránky podle `html[lang]`,
volba se pamatuje v `localStorage` (viz `src/i18n/bi.ts`, `src/scripts/i18n.ts`).
Slovník rozhraní: `src/i18n/ui.ts`.

## Úpravy obsahu

- projekty: `src/content/projects/{cs,en}/<slug>.md` (stejný název souboru v obou jazycích),
  obrázky v `public/images/projects/`
- profil, zkušenosti, dovednosti: `src/content/about/{cs,en}.md`
- sítě: `src/content/site/contact.yml`; e-mail, GitHub, video v ukázce a výběr prací: `src/site.config.ts`

## Technologie a licence

| Co | Verze | Licence |
| --- | --- | --- |
| [Astro](https://astro.build) – statický výstup | 7.x | MIT |
| [three.js](https://threejs.org) – 3D (načítá se líně) | 0.188 | MIT |
| [Lenis](https://github.com/darkroomengineering/lenis) – plynulý posun kolečkem myši | 1.3 | MIT |
| [Roboto Flex](https://fonts.google.com/specimen/Roboto+Flex) – písmo, hostované lokálně (`src/assets/fonts/`) | proměnná váha | SIL OFL 1.1 (`src/assets/fonts/OFL.txt`) |
| Ikony – Material Icons / loga sítí Simple Icons (inline SVG, `src/components/Icon.astro`) | – | Apache 2.0 / CC0 1.0 |

Vlastní CSS bez UI frameworku (`src/styles/`). Barvy majitele: `#191D28`, `#212837`,
`#69788C`, `#FFFFFF`, `#009AFF`, `#FF005B` (`src/styles/tokens.css`).

Pohyb (jen opacity a transform, nic nemění rozvržení; pravidla a tokeny v
**[docs/animace.md](docs/animace.md)**, tokeny v `src/styles/tokens.css`):

- odhalení při vstupu do viewportu – `src/scripts/motion.ts` (IntersectionObserver s předstihem,
  krátké odstupňování prvků, které vjedou naráz, `will-change` jen kolem animace);
- zvětšení karty videa a běžící pás v kontaktu podle polohy stránky – `src/scripts/scroll-fx.ts`
  (pasivní posluchač posunu + requestAnimationFrame, jen transform; na telefonu karta dojede
  na plnou šířku; pás se sám nehýbe, jede jen s posunem – WCAG 2.2.2). CSS
  `animation-timeline: view()` se nepoužívá: minifikátor ho sloučí do zkratky `animation`,
  kterou Chrome zahodí;
- obrázky `img[data-img]` se ukážou až po dekódování (inline skript v `BaseLayout.astro`);
- 3D místa se připojují po načtení v klidu a s předstihem (`ModelSlot.astro`);
  diagnostika: `?3d=off` v adrese 3D nepřipojí (zůstane statický obrázek);
- plynulý posun jen pro myš (`src/scripts/smooth-scroll.ts`).

`prefers-reduced-motion` vypne animace i plynulý posun (karta videa rovnou v plné velikosti).
Na dotyku nemají pevné prvky `backdrop-filter` (rozmazání by se při posunu počítalo v každém snímku).

## Pravidla pro vzhled a ovládání

Hlídá je CI (`npm run check:ui`, `npm run check:contrast`, Playwright testy):

- `:hover` jen v `@media (hover: hover)`, fokus přes `:focus-visible`;
- žádné `env(safe-area-inset-*)`; pevné prvky mají pevné rozměry;
- nic se po načtení neobjeví tak, aby posunulo obsah (CLS 0); rozvržení bez skriptů
  je stejné jako po nich;
- plynulý posun nerozbije dotyk, kotvy, klávesnici ani čtečky; vše jde ovládat klávesnicí;
- texty jsou čitelné bez JS i bez WebGL; kontrast textu WCAG AA.

## Ověření

Ověřuje se na GitHubu (majitel nechce místní buildy ani snímky obrazovky):

- **CI** (`.github/workflows/ci.yml`, u každého PR): `npm ci`, `npm run check`
  (check:ui, check:contrast, astro check), `npm run build` s výpisem velikostí,
  Playwright testy (telefon s Androidem + desktop): `tests/ui.spec.ts` (stránka),
  `tests/three.spec.ts` (3D).
- **Nasazení** (`.github/workflows/deploy.yml`): push do `main` → GitHub Pages.

Místně (jen když je potřeba): `npm ci`, `npm run check`, `npm run build && npm run test:ui`.
