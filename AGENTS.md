# Pokyny pro agenty

Statický web (Astro), base `/portfolio2`, čeština + angličtina (přepínání na místě).
Portfolio pro agentury, grafická i herní studia: 3D, motion a grafika pro značky a hry. Texty projektů: pole a návod
v `README.md`; tvrdit jen to, co majitel potvrdil (všechno jsou zatím vlastní projekty). Podrobnosti v `README.md`.

## Pravidla pro vzhled a ovládání (hlídá CI)

- `:hover` jen uvnitř `@media (hover: hover)`; zvýraznění fokusu přes `:focus-visible`, ne `:focus`.
- Žádné `env(safe-area-inset-*)` (Chrome na Androidu v prvním snímku vrací nenulový inset).
- Pevné prvky (lišta) mají pevné rozměry; nic se po načtení nesmí objevit tak, aby posunulo obsah (CLS 0).
- Nic neskrývat do doběhnutí skriptu; co závisí na JS, řídit přes třídu `html.js` / `html.motion`
  (animace jen přes opacity a transform – ne rozměry, ne velké clip-path/filter/stíny).
- Pohyb podle `docs/animace.md` (hlídá `tests/motion.spec.ts`):
  - doby, křivky, dráhy a odstupy jen z tokenů v `src/styles/tokens.css` (`--motion-*`, `--ease-*`,
    `--stagger`, `--reveal-y*`), žádné vlastní ms ani cubic-bezier;
  - animuje se jen `opacity` a `transform` (ne rozměry, `filter`, stíny, `background-size`, velký `clip-path`);
    jediná výjimka je křivka při posunu (`src/scripts/spline.ts`): `stroke-dashoffset` jen na krátkých
    SVG úsecích u hrotu, za podmínek v `docs/animace.md` (odstavec „Výjimka: čára…“ v části Výkon);
  - nabíhání s plynulým rozjezdem i dojezdem; větší prvek / delší dráha = delší trvání; průhlednost
    doběhne dřív než pohyb; sousední prvky po sobě (`--stagger`, nejvýš 4 kroky);
  - spouštění přes IntersectionObserver s předstihem; při posunu nečíst rozvržení (jeden pasivní
    posluchač + rAF, rozměry jen při změně velikosti); `will-change` jen krátce kolem animace;
  - těžká práce (3D) v klidu a s předstihem, ne při posunu; na dotyku žádný `backdrop-filter` na pevných prvcích;
  - `prefers-reduced-motion`: nic se neskrývá ani nehýbe; nic se samo nehýbe déle než 5 s
    (WCAG 2.2.2); jediná výjimka je smyčka „Dělám …“ v úvodu, která běží pořád a bez tlačítka (rozhodnutí majitele, bod 16).
- Plynulý scroll (Lenis) jen pro myš; dotyk, klávesnice a čtečky zůstávají nativní.
- Celý úvod je složený z obrazovek (`.screen`, `[data-stop]`: `100lvh`, obsah uvnitř `100svh`) a posun se na ně
  přichytává: na dotyku nativní `scroll-snap` (`HomePage.astro`), u myši `src/scripts/work-snap.ts`. Pro jeden
  vstup nikdy obojí. Nový obsah úvodu musí ležet v prvku s `data-stop`, jinak k němu prst nedojede. Patička úvodu je
  součástí obrazovky kontaktu, pod ní už nic není.
- Výjimka jen s důvodem: `/* check:ui allow <hover|focus|safe-area>: důvod */`.
- Nový ovladač → řádek v `CONTROLS` v `tests/ui.spec.ts`; nová sekce úvodní stránky → `src/lib/nav.ts`.

## 3D

Dvě místa pro model (`hero` v kontaktu, `outro` jen na zkušebně) – komponenta
`src/components/ModelSlot.astro`, scény v `src/three/`. V úvodu je statický render dvojníka (`src/components/Twin.astro`). Výměna modelu: `docs/3d-modely.md`.
Živý dvojník (`src/scripts/twin.ts`, `src/three/twin/`) se zapne sám, když existuje `public/models/twin.glb`; bez souboru se nestahuje nic navíc.
Smlouva na model, rozpočet a postup: `docs/dvojnik.md` (hlídá `npm run check:twin`). Plný MetaHuman a zdrojové soubory do repozitáře nepatří.

## Ověření

Majitel nechce snímky obrazovky ani místní buildy, preview a testy: ověřuje se na GitHubu
(CI u PR: `npm run check`, build, Playwright testy telefon + desktop).

## GitHub API a čekání na CI

Všechny projekty majitele sdílejí jeden účet GitHubu s limitem 5000 dotazů za hodinu.

- Nepoužívejte `gh run watch` ani smyčky, které se ptají častěji než jednou za 45 sekund.
- Čekejte přes `sleep` a jednotlivé dotazy `gh run view <id> --json status,conclusion`.
- Výpisy (`gh run view --log`) stahujte jednou, až po skončení běhu.
- Chyba `403 API rate limit exceeded` není výsledek běhu: počkejte na obnovu limitu.

## Pull requesty

PR otevřete hned na začátku jako draft (`gh pr create --draft`), ať je průběh vidět v aplikaci GitHub. Kontrola
běží u PR po každém pushi, proto ji k témuž commitu nespouštějte ještě ručně a pushujte ucelené kroky. Až je vše
hotové a kontrola zelená, doplňte popis a přepněte PR na připravený (`gh pr ready`). Draft se neslučuje;
slučuje majitel (sloučení = zveřejnění).

Jeden commit = jeden běh kontroly: spouští ji jen push do PR, nikdy ručně ani opakovaně bez změny kódu (výjimka: výpadek
GitHubu), pomocníci ji nespouštějí, dokud běží, nepushuje se a navazující PR se pushne až po sloučení předchozího.
Do commitů ani popisu PR nepatří značky, kterými GitHub přeskakuje běhy (`[skip ci]` a podobné): při sloučení se
dostanou do popisu commitu na `main` a web se pak nenasadí.
