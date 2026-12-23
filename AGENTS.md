# Pokyny pro agenty

Statický web (Astro), base `/portfolio2`, čeština + angličtina (přepínání na místě).
Experimentální verze portfolia; obsah je zkopírovaný z `micin360/portfolio`
(dvojí údržbu majitel vědomě přijal). Podrobnosti v `README.md`.

## Pravidla pro vzhled a ovládání (hlídá CI)

- `:hover` jen uvnitř `@media (hover: hover)`; zvýraznění fokusu přes `:focus-visible`, ne `:focus`.
- Žádné `env(safe-area-inset-*)` (Chrome na Androidu v prvním snímku vrací nenulový inset).
- Pevné prvky (lišta) mají pevné rozměry; nic se po načtení nesmí objevit tak, aby posunulo obsah (CLS 0).
- Nic neskrývat do doběhnutí skriptu; co závisí na JS, řídit přes třídu `html.js` / `html.motion`
  (animace jen přes opacity a transform – ne rozměry, ne velké clip-path/filter/stíny).
- Plynulý scroll (Lenis) jen pro myš; dotyk, kotvy, klávesnice a čtečky zůstávají nativní.
- Výjimka jen s důvodem: `/* check:ui allow <hover|focus|safe-area>: důvod */`.
- Nový ovladač → řádek v `CONTROLS` v `tests/ui.spec.ts`; nová sekce úvodní stránky → `src/lib/nav.ts`.

## 3D

Tři místa pro model (`hero`, `feature`, `outro`) – komponenta `src/components/ModelSlot.astro`,
scény v `src/three/`. Výměna modelu: `docs/3d-modely.md`.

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

PR otevírejte až s hotovou a ověřenou prací; slučuje majitel (sloučení = zveřejnění).
