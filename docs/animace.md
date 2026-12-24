# Animace a pohyb – pravidla

Platí pro všechny vstupní animace a přechody na webu. Tokeny jsou na jednom místě
v `src/styles/tokens.css`. Hlídají to testy `tests/motion.spec.ts` (simulace průchodu
stránkou se 4× zpomaleným CPU) a `tests/ui.spec.ts`.

## Pravidla

### Výkon (web.dev, MDN)

1. **Animovat jen `transform` a `opacity`.** Tyto vlastnosti zvládne kompozitor
   i ve chvíli, kdy je hlavní vlákno zaneprázdněné. Vlastnosti rozvržení (šířka,
   výška, okraje, `top`), `filter: blur`, `box-shadow`, `background-size` a velký
   `clip-path` stojí layout nebo překreslení v každém snímku. ([web.dev: Animations and performance](https://web.dev/articles/animations-and-performance),
   [web.dev: High-performance CSS animations](https://web.dev/articles/animations-guide))
2. **`will-change` jen krátce.** Nastavit ho chvíli předem (prvek se blíží viewportu)
   a po doběhnutí zase zrušit. Trvale nastavený `will-change` na desítkách prvků
   zabírá paměť GPU. ([web.dev: animations-guide](https://web.dev/articles/animations-guide))
3. **Nečíst rozvržení při posunu.** Žádné `getBoundingClientRect`/`offsetTop` v posluchači
   `scroll` (layout thrashing). Rozměry se změří při startu a při změně velikosti, při posunu
   se čte jen `scrollY`. Spouštění řídí `IntersectionObserver`, efekty vázané na posun
   jeden pasivní posluchač a `requestAnimationFrame` (`src/scripts/scroll-fx.ts`).
4. **Rozpočet snímku a dlouhé úlohy (RAIL).** Práce na snímek do ~10 ms (rozpočet je
   16 ms při 60 fps). Odezva na vstup do 100 ms. Práce v klidu po kouscích do 50 ms.
   Těžké věci (3D modul, kompilace scén) se dělají v klidu přes `requestIdleCallback`,
   s předstihem a po jedné, ne při posunu. ([web.dev: RAIL](https://web.dev/articles/rail);
   web.dev dnes doporučuje cíle podle Core Web Vitals, rozpočty RAIL ale pro animace platí dál.)
5. **Žádný posun rozvržení (CLS 0).** Obrázky mají pevné `width`/`height` a `decoding="async"`
   a ukážou se až po dekódování. Transformace rozvržení nemění.

**Výjimka: čára vykreslovaná při posunu (`stroke-dashoffset`).** Jen pro křivku
`src/scripts/spline.ts` a za těchto podmínek: křivka je rozdělená na krátké samostatné
`<svg>` úseky (nejvýš ~220 px na výšku), `stroke-dashoffset` se mění jen u úseku s hrotem,
takže prohlížeč překresluje jen malou plochu kolem hrotu. Hotové a skryté úseky se nepřekreslují.
Při posunu se nečte rozvržení. Tvar a délka se počítají jen při změně velikosti nebo jazyka.
Nad 3D scénou v kontaktu leží jen krátký měkký konec ve vlastní vrstvě, vykreslování scény nebrzdí.

- **Vrstvy.** Křivka leží nad veškerým obsahem (`pointer-events: none`, `aria-hidden`). Nad ní zůstává jen
  hlavička a video, které se zrovna přehrává.
- **Od začátku do konce.** Křivka je jedna souvislá čára. Začíná nad horním okrajem stránky a po načtení se
  plynule vykreslí do úvodu, končí v 3D scéně v kontaktu.
- **Měkký konec.** V kontaktu čára zeslábne a rozšíří se do záře, která barvou i místem navazuje na modré
  světlo scény. Není to `filter`: záře je dopředu připravené SVG z několika tahů s přechodem krytí
  (`glow` ve `spline.ts`) a s posunem se mění jen jeho `opacity`. Leží nad scénou a pod ztmavením, textem
  a tlačítky (`.spline-end` v `HomePage.astro`).
- **Hrot.** Drží se ve třech čtvrtinách výšky obrazovky (`TIP`), při rychlém posunu nejvýš mezi 65 a 85 %
  (`TIP_MIN`, `TIP_MAX`).
- **Barva podle plochy.** Úsek má pro každou plochu, do které zasahuje, vlastní `<svg>` přesně přes jejich
  průnik a v něm tutéž čáru v barvě té plochy: na barevné ploše (`.work-color`: práce,
  video, „Co dělám“) barva jejího písma (`src/lib/work-colors.ts`), jinde `--color-primary`. Zbytek ořízne okraj `<svg>`, takže je přechod ostrý i uprostřed
  dvojice. Žádný `mix-blend-mode`, maska ani `clip-path`.
- **Text.** Přes obří názvy a obrázky vést smí, přes větu, štítky, tlačítka, odkazy a obličej v úvodu ne:
  v jejich výšce jede volným pruhem vedle nich. Čemu se vyhýbá, je v `TEXTS` ve `scroll-fx.ts`, obličej je `TWIN_HEAD`
  v `src/lib/face.ts`. Na telefonu mají texty vpravo o 0,75 rem větší okraj, aby pruh zbyl.
- **Dojezd.** Vykreslená délka jde za posunem jako tlumená pružina bez překmitu (`STIFFNESS` ve `spline.ts`),
  takže se i při přichycení hladce rozjede a dojede.

S `prefers-reduced-motion` a bez JS se neukazuje: má smysl jen jako doprovod posunu (a bez JS nejde
tvar spočítat z rozvržení). Hlídá `tests/home.spec.ts` a `tests/ui.spec.ts`.

#### Tvar křivky

Mění se jen v `src/scripts/spline-route.ts`; kreslení, barvy a měření stránky zůstávají beze změny.

- `routePoints` najde body, kterými křivka projde. Stránku rozdělí na vodorovné pásy podle toho, co v nich
  překáží, v každém nechá volné svislé pruhy a ze všech cest vybere tu s nejnižší cenou (`price`): velké klidné
  oblouky, žádné dlouhé rovné svislice, dál od okrajů a textů. Nový text na stránce tak nepotřebuje žádnou úpravu.
- Oblouky mezi body jsou hladké (spojitá křivost) a nikdy nevyjedou mimo své konce.
- Konstanty nahoře v souboru: `LEAN` (jak prudce smí do strany), `RADIUS` (nejmenší poloměr oblouku), `SWAY` (jak
  moc se vlní), `arcHeight` (výška jednoho oblouku), `EDGE` (jak blízko k okraji), `GAP` (mezera od textu).
- Místo, kde končí v kontaktu, je `END` ve `scroll-fx.ts`. Když by padlo za nadpis, posune se nad něj (`END_ABOVE`); do strany smí uhnout
  nejvýš o `slide`, aby poslední oblouk nebyl ostrý.
- Tloušťka je `stroke` v `src/scripts/scroll-fx.ts`.

### Principy animace (Disney / *The Illusion of Life*, převedené na rozhraní)

6. **Slow in / slow out → křivka.** Nic nezačíná ani nekončí skokem: nabíhání má plynulý
   rozjezd i dlouhý dojezd (`--ease-standard`). Lineární křivka jen u pohybu přímo
   svázaného s posunem stránky. ([IxDF: Disney's 12 principles in UI](https://ixdf.org/literature/article/ui-animation-how-to-apply-disney-s-12-principles-of-animation-to-ui-design),
   [IBM Design: classic principles](https://www.ibm.com/design/language/animation/classic-principles))
7. **Timing → doba podle velikosti a dráhy.** Větší prvek a delší dráha znamenají delší
   trvání (viz tokeny). Malé stavové změny jsou krátké.
8. **Follow through / overlapping action → odstupňování a dvě rychlosti.** Prvky, které
   vjedou spolu, jdou po sobě s krátkým odstupem (`--stagger`, nejvýš 4 kroky, aby to nebylo
   pomalé). Průhlednost doběhne dřív než pohyb, takže text je čitelný dřív, než animace
   skončí.
9. **Staging → co je důležité, hýbe se samo.** Najednou nabíhá jen to, co právě vjíždí
   do viewportu. Nic se nehýbe jen tak v pozadí.
10. **Arcs, anticipation, squash & stretch** se na tomhle webu nepoužívají. Krátké svislé
    dráhy oblouk nepotřebují. Nájezd zpět (anticipation) by vstup zdržel a pružení by
    působilo hravě a nečitelně (IBM nedoporučuje křivky s odskokem).

### Material Design 3 – křivky a doby

11. **Vstup vs. odchod.** Prvek, který přijíždí zpoza okraje nebo masky s dlouhou dráhou,
    používá *emphasized decelerate* (`--ease-enter`). Odchod je kratší a používá
    *emphasized accelerate* (`--ease-exit`). Pro běžné změny je *standard* (`--ease-standard`).
    ([M3: Easing and duration – tokens](https://m3.material.io/styles/motion/easing-and-duration/tokens-specs),
    [Material Components Android: Motion](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md))
12. **Doby z řady M3.** short 50–200 ms, medium 250–400 ms, long 450–600 ms,
    extra long 700–1000 ms. Na webu se používá pět kroků (tabulka níže).

### Přístupnost

13. **`prefers-reduced-motion: reduce`.** Nic se neskrývá ani nehýbe: obsah je vidět hned,
    křivka se neukazuje, plynulý posun i přichytávání jsou vypnuté. (WCAG 2.3.3 Animation
    from Interactions, technika C39. [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions))
14. **Nic se samo nehýbe déle než 5 s** (WCAG 2.2.2 Pause, Stop, Hide, úroveň A).
    Jediná výjimka je smyčka „Dělám …“ v úvodu: běží pořád a bez tlačítka, protože to tak chce
    majitel (bod 16).
    ([W3C Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide))
15. **Bez JS je všechno vidět.** Co závisí na skriptu, se řídí třídami `html.js` / `html.motion`.

### Vyměňující se zaměření v úvodu („Dělám …“)

16. **Stálá smyčka.** Za pevným slovem „Dělám“ / „I make“ se v jednom okně
    s maskou stále dokola střídají zaměření (`focus` v `src/site.config.ts`). Je to hlavní věta
    úvodu, žádný koncový stav nemá.
    - Slovo stojí 2,4 s (`HOLD_MS`) a výměna trvá 0,9 s (`MOVE_MS`). Obě konstanty jsou nahoře
      v `src/scripts/focus-run.ts`; je to jediné místo mimo tokeny, kde se časy pohybu nastavují.
    - Slovo vyjede zespodu a odjede nahoru, jen `transform` a `opacity`, s křivkou
      `--ease-standard` (měkký dojezd). Odjezd má výjimečně stejnou dobu i křivku jako příjezd:
      obě slova jedou jako jeden pás a nepřekryjí se. Po posledním slově přijede zespodu první.
    - Běží sama. Stojí, jen když řádek není na obrazovce nebo když je karta prohlížeče skrytá. Rozjetá
      výměna vždy doběhne. Pak slovo znovu stojí celých 2,4 s.
    - Tlačítko pro pozastavení majitel výslovně nechce. Je to vědomá odchylka od WCAG 2.2.2; kdo pohyb
      nechce, má `prefers-reduced-motion` (stojí první slovo).
    - Okno má pevnou výšku řádku a šířku nejdelšího slova v daném jazyce (slova leží přes sebe). CLS 0.
      Do 44 rem je slovo na vlastním řádku.
    - Slova jsou společná pro oba jazyky (uvnitř `T`): přepnutí jazyka jen vymění text.
    - Čtečky mají celý výčet jako jednu větu. Střídající se slova jsou `aria-hidden`, změny se
      nehlásí (žádné `aria-live`). Bez JS a s `prefers-reduced-motion` stojí první slovo.
    - Logika je oddělená od vzhledu: `focus-run.ts` jen přepíná atributy (popis nahoře v souboru),
      pohyb a vzhled jsou v CSS v `src/components/FocusLoop.astro`, velikost písma určuje sekce.
    - Hlídá `tests/focus.spec.ts`; kontrast na renderu dvojníka `check:contrast`.

### Živý dvojník v úvodu

17. **Hýbe se, jen když se hýbe návštěvník.** Platí, když je na webu model (`src/three/twin/`):
    - Oči vyrazí hned (`--motion-state`), hlava se dotočí za nimi (`--motion-enter-lg`) a jen
      v omezeném rozsahu, výraz se mění za `--motion-enter`, mrknutí trvá `--motion-small`.
      Rychlosti jsou dojezdy se stejnou konstantou, takže nový cíl nikdy neudělá skok.
    - Do 5 s od posledního pohybu návštěvníka je klid: pohled se vrátí na něj, další mrknutí už
      nezačne a smyčka stojí (WCAG 2.2.2). Mimo obraz a na skryté kartě se nepočítá nic.
    - Nástup: canvas naběhne přes render (`--motion-enter-lg`), render pod ním zmizí
      (`--motion-small`) a teprve pak se hlava otočí a záběr odjede (`--motion-hero`). První snímek
      má oči, velikost i natočení jako render (`TWIN_RENDER.frame`), proto bez skoku.
    - Omezený pohyb: zůstává statický render, model se nestahuje.
    - Hlídá `tests/twin-model.spec.ts`.

## Pohybové tokeny (`src/styles/tokens.css`)

| Token | Hodnota | Kdy |
| --- | --- | --- |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` (M3 standard) | nabíhání s krátkou dráhou, stavové změny, hover |
| `--ease-enter` | `cubic-bezier(0.05, 0.7, 0.1, 1)` (M3 emphasized decelerate) | vstup s dlouhou dráhou zpoza masky / okraje (teď nepoužitá) |
| `--ease-exit` | `cubic-bezier(0.3, 0, 0.8, 0.15)` (M3 emphasized accelerate) | odchod (kratší než vstup) |
| `--motion-state` | 150 ms (M3 short3) | stavová vrstva (hover, stisk), barva |
| `--motion-small` | 300 ms (M3 medium2) | malý prvek nebo krátká dráha, odchod, **průhlednost textu** při nabíhání |
| `--motion-enter` | 500 ms (M3 long2) | **pohyb textu** při nabíhání, průhlednost velkých prvků |
| `--motion-enter-lg` | 700 ms (M3 extra-long1) | **pohyb velkých prvků** (obrázky prací, karty), prolnutí 3D scény, zoom náhledu |
| `--motion-hero` | 900 ms (M3 extra-long3) | nejdelší dráha: střídání slov „Dělám …“ (výchozí doba); dobíhání náhledu v kartě |
| `--stagger` | 69 ms | odstup sousedních prvků; nejvýš 4 kroky (276 ms) |
| `--reveal-y` | 0,8625–1,2938 rem (1,61vw) | dráha nabíhání textu (`data-reveal`) |
| `--reveal-y-lg` | 1,4375–2,3 rem (2,99vw) | dráha nabíhání velkých prvků (`data-reveal="lg"`) |
| `--reveal-scale` | 1,069 | náhled ve velké kartě se usadí z tohoto měřítka na 1 |

Síla efektů (dráhy, měřítka, odstup) je od PR #6 o 15 % větší než v PR #5
(přání majitele: „o 15 % výraznější“). Doby a křivky zůstaly: nejdelší dráha je 2,3 rem
(asi 37 px) za 700 ms, tedy pořád pomalý, měkký pohyb.

Nabíhání: text (`data-reveal`) = opacity `--motion-small` + transform `--motion-enter`
po dráze `--reveal-y`. Velký prvek (`data-reveal="lg"`) = opacity `--motion-enter`
+ transform `--motion-enter-lg` po dráze `--reveal-y-lg`. Obojí s křivkou `--ease-standard`.
Obrázek ve velkém prvku se navíc jemně „usadí“ (`transform: scale(--reveal-scale → 1)`, 1,069 → 1, `--motion-hero`,
uvnitř ořezu rámečku) – follow through: obrázek dobíhá o chvíli déle než rámeček.
Spouští se s předstihem (6 % výšky pod spodním okrajem), `will-change` se nastaví zhruba
půl obrazovky předem a zruší po doběhnutí.

Efekt svázaný s posunem je jediný, křivka: nemá dobu, její stav určuje poloha stránky. Video v ukázce
má od načtení konečnou velikost i polohu a s posunem se nemění.

## Přichytávání

Celá úvodní stránka je složená z obrazovek: úvod, video, práce, blok o AI agentech, čtyři položky „Co dělám“,
příběh a kontakt. Každá má atribut `data-stop` a výšku displeje (`100lvh`, obsah v horních `100svh`), navazují
na sebe bez mezer. Co se na nízké okno nevejde, obrazovku prodlouží. Poslední
obrazovka je kontakt i s patičkou: samostatnou nízkou patičku by tah prstem nahoru přejel a kontakt přeskočil.
Pro každý vstup běží jediný mechanismus:

- **Prst:** nativní `scroll-snap` v CSS (`src/components/pages/HomePage.astro`), `mandatory`
  a `scroll-snap-stop: always`, takže jeden švih = další obrazovka. Uvnitř vyšší obrazovky se posouvá volně.
- **Myš a touchpad:** `src/scripts/work-snap.ts` uvnitř Lenisu. První pohyb kolečkem rozjede stránku na
  další obrazovku (`MOVE_S`), dojezd setrvačnosti se zahodí. Vyšší obrazovka se čte volně, posun se zastaví na jejím
  konci a až další pohyb jede dál. `lenis/snap` se nepoužívá: čeká, až se kolečko uklidní, a setrvačnost touchpadu
  ho pustí o několik obrazovek dál.
- **Klávesnice, posuvník, kotvy, Zpět, hledání na stránce:** nativně. Kotvy z hlavičky vedou na začátek obrazovky.
- **`prefers-reduced-motion`:** žádné přichytávání, jen obyčejný posun.

Pásy ukázek v „Co dělám“ se posouvají do strany nativně s vlastním `scroll-snap` (`SampleCarousel.astro`), nic se
nepřehrává samo. Svislý tah a kolečko nad pásem patří stránce, vodorovný pohyb pásu (`data-lenis-prevent-horizontal`).

Nová obrazovka = prvek s `class="screen"` a `data-stop`; skript, křivka i testy si ji najdou samy.

Svižnost volného posunu kolečkem určuje `LERP` a dojezd na kotvu `ANCHOR_S` v `src/scripts/smooth-scroll.ts`.
Hlídá `tests/snap.spec.ts`.

## Jak přidat animaci

1. Použijte tokeny, žádné vlastní milisekundy ani křivky (výjimka: časy smyčky v bodě 16).
2. Jen `opacity` a `transform`. Výjimka: barva u malých ovladačů při změně stavu.
3. Vstupní animace přes `data-reveal` / `data-reveal="lg"` (skrývá se jen s `html.motion`).
4. Ověřte to testem. `tests/motion.spec.ts` hlídá vlastnosti, doby, křivky, odstupňování,
   konečný stav, dlouhé úlohy, CLS a omezený pohyb.
