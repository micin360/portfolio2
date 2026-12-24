# portfolio2

Portfolio Martina Luskače – 3D, motion a grafika pro značky a hry. Jednostránkový „zážitkový“
web s 3D scénami, plynulým posunem a velkou typografií.

**Adresa:** https://micin360.github.io/portfolio2/ (nasazuje se pushem do `main`)
· Současný web: https://micin360.github.io/portfolio/ (repo `micin360/portfolio`, beze změny)

Obrázky a technické popisy projektů pocházejí z `micin360/portfolio`; texty a struktura
tohoto webu jsou vlastní a udržují se tady.

## Stránky a sekce

| Adresa | Co je na ní |
| --- | --- |
| `/portfolio2/`, `/portfolio2/en/` | úvodní stránka (sekce níže) |
| `/portfolio2/projects/` | 12 hlavních prací jako barevné plochy ve dvou skupinách a odkaz na Lab; přímé odkazy `/projects/#znacky` (Značky a reklama) a `/projects/#hry` (Hry a real-time) |
| `/portfolio2/lab/` | cvičení, techniky a nástroje (vše, co není mezi hlavními pracemi) |
| `/portfolio2/ezdraft/` | EZDraft: co umí, kam míří a jak ho Martin řídí s AI agenty; texty v `src/content/ezdraft/{cs,en}.yml` |
| `/portfolio2/projects/<slug>/` | krátká případová studie v barvě práce: obří název, hlavní obrázek, hned za ním postup (co jsem dělal, jak, technický postup, nástroje), další obrázky, videa a další práce |

Úvodní stránka je složená z obrazovek na výšku displeje a posun se na ně přichytává (`docs/animace.md`).
Sekce v pořadí (`src/lib/nav.ts`, komponenta `src/components/pages/HomePage.astro`):

1. **`#uvod`** – digitální dvojník od kraje ke kraji (`src/components/Twin.astro`, obrázek `public/images/twin-render.webp`),
   „Dělám …“ se slovy, která se stále dokola střídají (`src/components/FocusLoop.astro`), dvě tlačítka a obří jméno.
2. **`#ukazka`** – místo pro showreel, zatím s videem Bota z bublin, na ploše v barvě jeho pozadí;
   YouTube se načte až po kliknutí.
3. **`#prace`** – 9 prací. Každá má výšku celé obrazovky a navazují na sebe bez mezer; dvojice stojí na širším
   displeji vedle sebe. Každá práce má vlastní
   barvu plochy a písma (`src/lib/work-colors.ts`, kontrast hlídá `check:contrast`), jednu větu, štítky
   (`src/components/ProjectTags.astro`) a odkaz „Jak vznikla práce“ na detail. Výběr, pořadí, věty
   a obrázky jsou v `src/lib/home.ts`; `focus` je podstatná část obrázku, která se nikdy neuřízne.
4. **`#agenti`** – krátký blok o řízení AI agentů s odkazem na `/ezdraft/` (`src/components/AgentsBlock.astro`,
   texty `agents.*` v `src/i18n/ui.ts`; není v navigaci).
5. **`#dovednosti`** – „Co dělám“: čtyři oblasti, každá na celou obrazovku v barvách jedné z prací, s nástroji (`src/lib/home.ts`)
   a pásem ukázek z Labu a projektů (`src/components/SampleCarousel.astro`). Které ukázky kam patří, jejich pořadí
   a podstatná část obrázku jsou v `src/lib/service-samples.ts`; názvy a popisy se berou z textů projektů.
6. **`#profil`** – příběh (`src/content/about/`) a zkušenosti (`src/lib/home.ts`).
7. **`#kontakt`** – výzva s interaktivní 3D scénou (místo `hero`), e-mail, CV, podmínky spolupráce (`#spoluprace`) a patička.
8. Patička – sítě (`src/content/site/contact.yml` + GitHub) a stránky, které v liště nejsou.

Vnitřní stránky mají stejný vzhled jako úvod. Barva práce platí na úvodu, ve výpisech i na detailu
(třída `.work-color` v `src/styles/global.css`). Hlavní obrázek detailu je stejný jako na úvodu, jinak
`thumbnail`; výřezy karet a soubory s okraji řeší `CROPS` v `src/lib/work-images.ts`.

Obří nadpisy (`src/components/BigText.astro`) mají velikost spočítanou z tabulky šířek písmen
(`src/lib/wide-font.ts`), takže se vejdou na každý displej. Znak, který v tabulce chybí, zastaví sestavení:
je potřeba ho přidat do souboru písma `src/assets/fonts/roboto-flex-cs-wdth.woff2` i do tabulek. Řádkování
se počítá z výšky znaků (`INK` tamtéž): řádky jsou co nejhustší, ale háčky, čárky a dotahy se nikdy nedotknou.

Mapa webu `/portfolio2/sitemap.xml` vzniká při sestavení (`src/pages/sitemap.xml.ts`), nová stránka = řádek v `PAGES`.

Hlavička: jméno (na úvod), čtyři odkazy (Práce, Co dělám, Příběh, Kontakt) a přepínač jazyka. Na telefonu jméno
odpadá. Při posunu dolů se schová, při posunu nahoru vrátí (`src/scripts/header.ts`).

## 3D modely

Dvě místa: `hero` (v kontaktu) a `outro` (jen na zkušebně, na stránce není) –
komponenta `src/components/ModelSlot.astro`, scény v `src/three/`. Když v `public/models/` chybí `<slot>.glb`, vykreslí se zástupný
objekt; bez WebGL nebo bez JS zůstane statický obrázek z CSS.

**Jak model vyměnit: [docs/3d-modely.md](docs/3d-modely.md).**

**Digitální dvojník v úvodu** (`src/components/Twin.astro`) je statický render, dokud v repozitáři není
`public/models/twin.glb`. S ním se přes render vykreslí živá hlava, která sleduje kurzor nebo prst, mrká
a u výzvy ke kontaktu se usměje. Smlouva na model, rozpočet a postup krok za krokem:
**[docs/dvojnik.md](docs/dvojnik.md)**, kontrola souboru `npm run check:twin`, zkušebna
`/portfolio2/lab/twin/` (`noindex`, není v navigaci).

Portrét, který se dívá za kurzorem (`src/components/GazePortrait.astro`, návod
[docs/metahuman-pohled.md](docs/metahuman-pohled.md)), teď na stránce není; komponenta a skripty zůstávají v repozitáři.

Zkušebna obou scén: `/portfolio2/lab/3d/` (`src/pages/lab/3d.astro`, `noindex`,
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
- příběh: `src/content/about/{cs,en}.md`; věty u prací na úvodu, „Co dělám“ a zkušenosti: `src/lib/home.ts`
- sítě: `src/content/site/contact.yml`; e-mail, GitHub, video v ukázce a seznam hlavních prací: `src/site.config.ts`
- CV: stránky `/cv/` a `/en/cv/` (`src/pages/cv/_Cv.astro`, `noindex`) berou většinu textů z obsahu webu;
  PDF `/cv/martin-luskac-cv.pdf` a `-en.pdf` z nich vytiskne `npm run build:cv` v CI i při nasazení
  (do gitu se neukládají). Tlačítko „Stáhnout CV“ se vypíná v `src/site.config.ts` (`cv`)

### Pole projektu

| Pole | Co do něj patří |
| --- | --- |
| `title` | název pro lidi, ne název techniky |
| `description` | jedna věta: co to je a k čemu by se to hodilo (`lead` = delší znění na detailu, volitelné) |
| `did` | „Co jsem dělal“ – role v odrážkách |
| `how` | „Jak“ – 2–4 srozumitelné věty |
| `note` | upřesnění, které musí být vidět (neoficiální koncept, bez spojení se značkou) |
| `client` | jméno klienta; prázdné = štítek „Vlastní projekt“ |
| `group` | `brands` (Značky a reklama) nebo `games` (Hry a real-time); u hlavních prací povinné |
| `gallery` | další obrázky; když mají `caption`, ukážou se jako očíslovaný postup |
| `missingStep` | mezikrok, který ještě chybí („Sem přijde model bez materiálů“); jen seznam toho, co chybí, na webu se neukazuje. Označená místa na detailu zapíná `missingSteps` v `src/site.config.ts` (pak upravte i test v `tests/pages.spec.ts`). Až bude obrázek v `gallery`, řádek smažte |
| `thumbnail` | hlavní obrázek; bez něj je z projektu řádek s textem (žádné zástupné obrázky) |
| `thumbnailPosition` | výřez v kartě 4 : 3, např. `"50% 66%"` |
| `draft` | `true` = projekt se nikde nesestaví ani neodkáže (stačí v jednom jazyce) |
| tělo souboru | technické detaily, na webu v rozbalovacím „Technický postup“ |

### Jak přidat klientskou zakázku

1. Zkopírujte `src/content/projects/cs/sablona-zakazky.md` i `src/content/projects/en/sablona-zakazky.md`
   pod stejným novým názvem v obou jazycích (název souboru = adresa projektu).
2. Vyplňte texty a do `client` napište jméno klienta. Uvádějte jen to, co klient dovolil zveřejnit.
3. Obrázky dejte do `public/images/projects/` (náhled 1600 px široký + menší `-thumb` 800 px)
   a doplňte `thumbnail`, `thumbnailSmall`, `thumbnailAlt`, případně `gallery` a `videos`.
4. Dokud je v souboru `draft: true`, projekt na webu není. Až bude hotový, řádek smažte.
5. Má-li patřit mezi hlavní práce, přidejte název souboru do `work` v `src/site.config.ts`
   na požadované místo a zkontrolujte `group`. Na úvodní stránku se dostane přes
   `HOME_WORKS` v `src/lib/home.ts`.
   Jinak se objeví na `/lab/`. Každá práce s obrázkem potřebuje dvojici barev
   v `src/lib/work-colors.ts`. Výběr hlídají `BRANDS`, `GAMES` a `HOME` v `tests/content.spec.ts`.

## Technologie a licence

| Co | Verze | Licence |
| --- | --- | --- |
| [Astro](https://astro.build) – statický výstup | 7.x | MIT |
| [three.js](https://threejs.org) – 3D (načítá se líně) | 0.188 | MIT |
| [Lenis](https://github.com/darkroomengineering/lenis) – svižný posun kolečkem myši | 1.3 | MIT |
| [Roboto Flex](https://fonts.google.com/specimen/Roboto+Flex) – písmo, hostované lokálně (`src/assets/fonts/`) | proměnná váha | SIL OFL 1.1 (`src/assets/fonts/OFL.txt`) |
| Ikony – Material Icons / loga sítí Simple Icons (inline SVG, `src/components/Icon.astro`) | – | Apache 2.0 / CC0 1.0 |

Vlastní CSS bez UI frameworku (`src/styles/`). Barvy majitele: `#191D28`, `#212837`,
`#69788C`, `#FFFFFF`, `#009AFF`, `#FF005B` (`src/styles/tokens.css`).

Pohyb (jen opacity a transform, nic nemění rozvržení; pravidla a tokeny v
**[docs/animace.md](docs/animace.md)**, tokeny v `src/styles/tokens.css`):

- odhalení při vstupu do viewportu – `src/scripts/motion.ts` (IntersectionObserver s předstihem,
  krátké odstupňování prvků, které vjedou naráz, `will-change` jen kolem animace);
- křivka vykreslovaná s posunem nad obsahem, v barvě podle plochy pod ní – trasa `src/scripts/spline-route.ts`
  (jak ji změnit: `docs/animace.md`, „Tvar křivky“), kreslení `spline.ts`, měření a posun `scroll-fx.ts`. CSS
  `animation-timeline: view()` se nepoužívá: minifikátor ho sloučí do zkratky `animation`,
  kterou Chrome zahodí;
- obrázky `img[data-img]` se ukážou až po dekódování (inline skript v `BaseLayout.astro`);
- 3D místa se připojují po načtení v klidu a s předstihem (`ModelSlot.astro`);
  diagnostika: `?3d=off` v adrese 3D nepřipojí (zůstane statický obrázek);
- slova za „Dělám“ v úvodu – `src/scripts/focus-run.ts`. Seznam slov je ve `focus` v `src/site.config.ts`.
  Časy jsou dvě konstanty nahoře ve skriptu: `HOLD_MS` = 2400 (jak dlouho slovo stojí, v ms)
  a `MOVE_MS` = 900 (jak dlouho trvá výměna). Smyčka běží sama, stojí jen mimo
  obrazovku a ve skryté kartě;
- posun: na dotyku nativní s přichytáváním v CSS, u myši Lenis (`src/scripts/smooth-scroll.ts`) s krokováním
  po pracích (`src/scripts/work-snap.ts`).

`prefers-reduced-motion` vypne animace, plynulý posun i přichytávání (křivka se neukazuje, hlavička stojí,
v úvodu stojí první slovo).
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
  (check:ui, check:contrast, check:twin, astro check), `npm run build` s výpisem velikostí,
  Playwright testy (telefon s Androidem + desktop): `tests/ui.spec.ts` (stránka),
  `tests/home.spec.ts` (vzhled úvodní stránky na 360 až 1920 px i na šířku: práce na celou obrazovku, výřezy,
  kontrast, video, křivka), `tests/headings.spec.ts` (řádky obřích nadpisů), `tests/carousel.spec.ts` (pásy ukázek), `tests/snap.spec.ts` (přichytávání prstem a kolečkem),
  `tests/pages.spec.ts` (vzhled vnitřních stránek na stejných šířkách),
  `tests/content.spec.ts` (obsah: výběr prací, Lab, zakázaná slova, koncepty),
  `tests/motion.spec.ts` (pohyb), `tests/three.spec.ts` (3D), `tests/twin.spec.ts` a `tests/twin-model.spec.ts` (dvojník:
  render, živý model, kontrola souboru).
- **Nasazení** (`.github/workflows/deploy.yml`): push do `main` → GitHub Pages.

Místně (jen když je potřeba): `npm ci`, `npm run check`, `npm run build && npm run test:ui`.
