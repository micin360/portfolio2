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
Žádná vrstva přes celou obrazovku nad 3D scénami. Křivka je za sekcemi a pod textem je
ztlumená (`--spline-dim`, hlídá `check:contrast`). S `prefers-reduced-motion` a bez JS se
neukazuje: má smysl jen jako doprovod posunu, staticky by byla jen další čára za textem
(a bez JS nejde tvar spočítat z rozvržení).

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
   skončí. Jméno v úvodu: druhý řádek navazuje na první, doprovodné texty přijdou po něm.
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
    karta videa má rovnou plnou velikost, plynulý posun je vypnutý. (WCAG 2.3.3 Animation
    from Interactions, technika C39. [W3C Understanding 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions))
14. **Nic se samo nehýbe déle než 5 s** (WCAG 2.2.2 Pause, Stop, Hide, úroveň A). Běžící pás
    v kontaktu jede jen s posunem stránky. Ikona „posuňte“ se zopakuje jen dvakrát (3,6 s).
    Jediná výjimka je smyčka „Dělám …“ v úvodu: běží pořád, a proto má tlačítko pro pozastavení (bod 16).
    ([W3C Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide))
15. **Bez JS je všechno vidět.** Co závisí na skriptu, se řídí třídami `html.js` / `html.motion`.

### Vyměňující se zaměření v úvodu („Dělám …“)

16. **Stálá smyčka, kterou jde zastavit.** Za pevným slovem „Dělám“ / „I make“ se v jednom okně
    s maskou stále dokola střídají zaměření (`focus` v `src/site.config.ts`). Je to hlavní věta
    úvodu, žádný koncový stav nemá.
    - Slovo stojí 2,4 s (`HOLD_MS`) a výměna trvá 0,9 s (`MOVE_MS`). Obě konstanty jsou nahoře
      v `src/scripts/focus-run.ts`; je to jediné místo mimo tokeny, kde se časy pohybu nastavují.
    - Slovo vyjede zespodu a odjede nahoru, jen `transform` a `opacity`, s křivkou
      `--ease-standard` (měkký dojezd). Odjezd má výjimečně stejnou dobu i křivku jako příjezd:
      obě slova jedou jako jeden pás a nepřekryjí se. Po posledním slově přijede zespodu první.
    - Smyčka stojí, když řádek není na obrazovce, když je karta prohlížeče skrytá, když je na řádku
      myš a když má tlačítko fokus z klávesnice. Rozjetá výměna vždy doběhne. Pak slovo znovu
      stojí celých 2,4 s.
    - Tlačítko pozastavit / pustit je povinné (WCAG 2.2.2). Výslovné „pustit“ platí, i když je
      na řádku pořád myš nebo fokus.
    - Okno má pevnou výšku řádku a šířku nejdelšího slova v daném jazyce (slova leží přes sebe),
      místo tlačítka je vyhrazené předem. CLS 0. Do 44 rem je slovo na vlastním řádku.
    - Slova jsou společná pro oba jazyky (uvnitř `T`): přepnutí jazyka jen vymění text.
    - Čtečky mají celý výčet jako jednu větu. Střídající se slova jsou `aria-hidden`, změny se
      nehlásí (žádné `aria-live`). Bez JS a s `prefers-reduced-motion` stojí první slovo
      a tlačítko se neukáže.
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
| `--ease-enter` | `cubic-bezier(0.05, 0.7, 0.1, 1)` (M3 emphasized decelerate) | vstup s dlouhou dráhou zpoza masky / okraje (jméno v úvodu, panel menu) |
| `--ease-exit` | `cubic-bezier(0.3, 0, 0.8, 0.15)` (M3 emphasized accelerate) | odchod (kratší než vstup) |
| `--motion-state` | 150 ms (M3 short3) | stavová vrstva (hover, stisk), barva |
| `--motion-small` | 300 ms (M3 medium2) | malý prvek nebo krátká dráha, odchod, **průhlednost textu** při nabíhání |
| `--motion-enter` | 500 ms (M3 long2) | **pohyb textu** při nabíhání, průhlednost velkých prvků |
| `--motion-enter-lg` | 700 ms (M3 extra-long1) | **pohyb velkých prvků** (karty prací, panel menu), prolnutí 3D scény, zoom náhledu |
| `--motion-hero` | 900 ms (M3 extra-long3) | nejdelší dráha: jméno v úvodu vyjíždí zpoza masky; dobíhání náhledu v kartě |
| `--stagger` | 69 ms | odstup sousedních prvků; nejvýš 4 kroky (276 ms), úseky odstavce po sobě |
| `--reveal-y` | 0,8625–1,2938 rem (1,61vw) | dráha nabíhání textu (`data-reveal`) |
| `--reveal-y-lg` | 1,4375–2,3 rem (2,99vw) | dráha nabíhání velkých prvků (`data-reveal="lg"`) a panelu menu |
| `--reveal-scale` | 1,069 | náhled ve velké kartě se usadí z tohoto měřítka na 1 |
| `--reel-scale-start` | 0,816 | karta videa na počítači: počáteční měřítko (→ 1 podle posunu) |
| `--reel-scale-start-narrow` | 0,839 | karta videa na telefonu (pod 48 rem): počáteční měřítko → plná šířka |
| `--marquee-speed` | 0,4025 | běžící pás: px posunu pásu na 1 px posunu stránky |

Síla efektů (dráhy, měřítka, odstup, rychlost pásu) je od PR #6 o 15 % větší než v PR #5
(přání majitele: „o 15 % výraznější“). Doby a křivky zůstaly: nejdelší dráha je 2,3 rem
(asi 37 px) za 700 ms, tedy pořád pomalý, měkký pohyb.

Nabíhání: text (`data-reveal`) = opacity `--motion-small` + transform `--motion-enter`
po dráze `--reveal-y`. Velký prvek (`data-reveal="lg"`) = opacity `--motion-enter`
+ transform `--motion-enter-lg` po dráze `--reveal-y-lg`. Obojí s křivkou `--ease-standard`.
Náhled ve velké kartě se navíc jemně „usadí“ (`transform: scale(--reveal-scale → 1)`, 1,069 → 1, `--motion-hero`,
uvnitř ořezu karty) – follow through: obrázek dobíhá o chvíli déle než karta.
Spouští se s předstihem (6 % výšky pod spodním okrajem), `will-change` se nastaví zhruba
půl obrazovky předem a zruší po doběhnutí.

Efekty svázané s posunem (karta videa, běžící pás) nemají dobu: jejich stav určuje poloha
stránky. Karta: `scale` 0,816 → 1 (telefon 0,839 → 1 na plnou šířku; tokeny `--reel-scale-start*`) s plynulým dojezdem.

## Jak přidat animaci

1. Použijte tokeny, žádné vlastní milisekundy ani křivky (výjimka: časy smyčky v bodě 16).
2. Jen `opacity` a `transform`. Výjimka: barva u malých ovladačů při změně stavu.
3. Vstupní animace přes `data-reveal` / `data-reveal="lg"` (skrývá se jen s `html.motion`).
4. Ověřte to testem. `tests/motion.spec.ts` hlídá vlastnosti, doby, křivky, odstupňování,
   konečný stav, dlouhé úlohy, CLS a omezený pohyb.
