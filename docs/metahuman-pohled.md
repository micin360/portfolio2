# Portrét, který se dívá na návštěvníka: co vyrenderovat

> Portrét teď na úvodní stránce není: v úvodu je render dvojníka (`src/components/Twin.astro`).
> Komponenta `GazePortrait.astro` a skripty zůstávají v repozitáři, návod platí, kdyby se vrátil.

Na web nejde žádný 3D model. V Unrealu vyrenderujete **50 obrázků** (45 směrů pohledu a 5 snímků
mrknutí), skript z nich udělá jeden velký obrázek (atlas) a web podle kurzoru vybírá, který kousek
ukáže. ZenBlink tedy pracuje jen v Unrealu při renderu, ne v prohlížeči.

Dokud snímky nejsou, web ukazuje dosavadní render z projektu Metahuman Likeness.

**Co je ověřené:** návod počítá s **UE 5.9**. Nastavení renderu je z dokumentace Epicu k 5.9, nastavení
ZenBlinku z jeho dokumentace. Názvy ovladačů a funkcí jsou zkontrolované přímo v souborech UE 5.5
a MetaHumana 5.5; poznámky k vydání 5.9 žádnou jejich změnu neuvádějí, ale v 5.9 je zkontrolujte.
Co ověřené není, má značku **[neověřeno]**. Celý postup v editoru zatím nikdo neprošel, proto
začněte zkouškou na pár snímcích (krok 4).

## 1. Co má vzniknout

- 50 souborů PNG, **1080 × 1350 px** (poměr stran 4 : 5), 8 bitů, číslované bez mezer
  `gaze.0000.png` až `gaze.0049.png`.
- Snímky **0–44**: mřížka 9 sloupců × 5 řádků. Začíná vlevo nahoře a jde po řádcích, **vždy
  z pohledu návštěvníka** (vlevo = levá strana obrazovky).
- Snímky **45–49**: mrknutí při pohledu přímo do kamery.
- Snímek **22** je přesně uprostřed: pohled rovně do kamery.

| Řádek (kam se dívá) | Snímky zleva doprava |
| --- | --- |
| úplně nahoru | 0 1 2 3 4 5 6 7 8 |
| trochu nahoru | 9 10 11 12 13 14 15 16 17 |
| rovně | 18 19 20 21 **22** 23 24 25 26 |
| trochu dolů | 27 28 29 30 31 32 33 34 35 |
| úplně dolů | 36 37 38 39 40 41 42 43 44 |
| mrknutí | 45 přivřené · 46 skoro zavřené · 47 zavřené · 48 otevírá se · 49 skoro otevřené |

### Kam má mířit pohled

Většinu udělají oči, hlava se jen přidá. Hodnoty jsou výchozí návrh, upravte je podle oka.

| Sloupec | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hlava do strany | −10° | −7,5° | −5° | −2,5° | 0° | 2,5° | 5° | 7,5° | 10° |

| Řádek | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| hlava nahoru | 6° | 3° | 0° | −3° | −6° |

Oči mají v krajních snímcích být zřetelně stranou, ale duhovka nesmí zajet celá do koutku.
Rozestupy mezi snímky musí být pravidelné, jinak bude pohled na webu cukat.

## 2. Scéna: všechno kromě očí a hlavy stojí

Snímky se na webu prolínají. Cokoli se mezi nimi pohne, bude blikat.

1. **Kopie projektu.** Pracujte v kopii, ať se původní projekt nezmění.
2. **Kamera.** Cine Camera Actor rovně proti obličeji, ve výšce očí, záběr na hlavu a ramena. Hlava
   uprostřed, nad vlasy trochu místa. Delší ohnisko (třeba 85 mm), aby se obličej nezkresloval.
   Focus Method nastavte na *Manual* a zaostřete na oči. Kameru zamkněte (pravým tlačítkem v Outlineru
   → Transform → Lock Actor Movement) a v sekvenci jí nedávejte žádné klíče.
3. **Expozice.** V Post Process Volume nebo na kameře: Exposure → Metering Mode **Manual**. Automatická
   expozice by každý snímek zesvětlila jinak.
4. **Světlo.** Bez animace. Dnešní render je hodně tmavý, na malé ploše by oči zanikly. Dejte víc
   světla na obličej, slabší protisvětlo na vlasy a malý odlesk do očí.
5. **Tělo.** Klidový postoj, žádná animace ani dýchání.
6. **Vlasy a vousy.** Vypněte simulaci: v asetech Groom na záložce Physics odškrtněte
   *Enable Simulation*, nebo při renderu použijte příkaz `r.HairStrands.Simulation 0` (krok 5).
7. **Pozadí.** Jednobarevné `#191D28` (barva webu). Rovná plocha za hlavou s materiálem *Unlit* je
   nejjednodušší, jen ji po renderu zkontrolujte kapátkem: tónování obrazu může odstín posunout.
   Druhá možnost je průhledné pozadí (krok 5), barvu pak doplní skript.

## 3. Pohledy a mrknutí: vyberte jednu cestu

| Cesta | Verze UE | Stav |
| --- | --- | --- |
| A: ZenBlink | 5.6, 5.7, 5.8 | podpora podle stránky na Fabu |
| A: ZenBlink | 5.9 | jen předběžná: changelog 3.0.3 uvádí „provisional support for Unreal Engine 5.9 Preview“, Fab 5.9 neuvádí |
| B: Control Rig bez pluginu | 5.9 i 5.5 | plugin není potřeba |

Pro těch 50 snímků plugin nutný není. Když ZenBlink v 5.9 zlobí, použijte cestu B.

### Převod MetaHumana do 5.9

- Projekt otevřete přes **Open a copy**, ne převodem na místě. Původní projekt si nechte.
- Projekt z verze 5.8 stačí podle Epicu otevřít v 5.9 a postavy fungují dál.
- Převod z 5.5 tyto stránky Epicu nepopisují. **[neověřeno]** Po otevření zkontrolujte tvář, vlastní vlasy
  a to, že v sekvenci jdou hýbat oči.
- Když se převod nepovede, vyrenderujte snímky cestou B v 5.5, kde MetaHuman funguje. Na webu rozdíl nebude.

### Cesta A: ZenBlink

1. Nainstalujte z Fabu nejnovější ZenBlink (pro 5.9 aspoň 3.0.3). Když se pro 5.9 nenabízí, potřebujete
   UE 5.8 nebo cestu B.
2. Projekt už je otevřený jako kopie v nové verzi (viz výš).
3. Edit → Plugins → *ZenBlink* → zapnout a restartovat editor. Vyberte MetaHumana v Outlineru,
   klikněte na ikonu ZenBlink a zvolte **No** (jen tento herec v levelu).
4. Do levelu vložte prázdný Actor (třeba malou kouli, *Actor Hidden In Game*) jako **cíl pohledu**.
5. Na komponentě ZenBlink nastavte:
   - **Movement Mode** = Follow Target, **Target To Follow** = cíl, **Follow Range** = 0 (bez omezení);
   - **Eye Mode** = Follow Target;
   - **UseHeadMovement** zapnout, **HeadRotationLimit** 10, **HeadMovementStrength** podle oka;
   - vypnout vše, co se hýbe samo: **BlinkEnable**, **EyeAttentionSaccadeEnable**,
     **EyeMicroSaccadicEnable**, **FacialIdleEnable**, **BreathingEnable** a **bEnableOvershoot**;
   - **HeadSmoothing** na 0, aby hlava za cílem nedojížděla. **[neověřeno]**
6. Cíl posouvejte v rovině kolmé ke kameře, asi 100 cm před obličejem. Střed mřížky je přesně
   v ose kamery. Krajní sloupce asi ±45 cm, krajní řádky asi ±25 cm, mezi nimi rovnoměrně.
   V Sequenceru dostane cíl na každý snímek jeden klíč (klávesa S) v pořadí podle tabulky.
7. ZenBlink počítá pohled za běhu. Když ve zkušebním renderu pohled zaostává za cílem, dejte každé
   poloze 10 snímků (sekvence pak má 500 snímků) a při výrobě atlasu přidejte `--step 10`:
   skript vezme z každé desítky poslední.
   **[neověřeno]** Dokumentace ZenBlinku se o Movie Render Queue nezmiňuje.
8. **Mrknutí:** ruční spuštění dokumentace nepopisuje. Udělejte ho přes Control Rig jako v cestě B
   (ovladače `CTRL_L_eye_blink` a `CTRL_R_eye_blink`) s cílem uprostřed. ZenBlink umí pohyb také
   zapéct do animace: pravým na stopu *Face* nebo *Body* → **Bake ZenBlink Animations**.

### Cesta B: bez pluginu, Control Rig (5.9 i 5.5)

1. Vytvořte Level Sequence (30 fps, rozsah 0–50) a přetáhněte do ní MetaHumana a kameru. Přibudou stopy
   **MetaHuman_ControlRig** (tělo) a **Face_ControlBoard_CtrlRig** (tvář). Animační stopy smažte.
2. Pohled řídí tyto ovladače:

   | Ovladač | Kde | Co dělá |
   | --- | --- | --- |
   | `CTRL_C_eye` | tvář | obě oči najednou, vodorovně a svisle (−1 až 1) |
   | `CTRL_lookAtSwitch` | tvář | **nechte vypnuté**, jinak oči řídí cíl `CTRL_C_eyesAim` |
   | `CTRL_L_eye_blink`, `CTRL_R_eye_blink` | tvář | mrknutí levého a pravého oka (0 až 1) |
   | `head_ctrl` | tělo | natočení hlavy |

3. Klíče na 50 snímků nemusíte zadávat ručně. Zapněte plugin *Python Editor Script Plugin*, otevřete
   sekvenci a přes **Tools → Execute Python Script** spusťte
   [`scripts/gaze_sequencer.py`](../scripts/gaze_sequencer.py). Nastavení (krajní polohy očí a hlavy,
   znaménka, osy) je nahoře v souboru. **[neověřeno]** Skript používá funkce, které jsou v UE 5.5, ale
   v editoru ještě neběžel. Když v 5.9 ohlásí neznámý ovladač, najděte jeho název
   v Anim Outlineru. Pusťte ho v kopii sekvence.
4. Ručně to jde také: na každém snímku nastavte `CTRL_C_eye` a `head_ctrl` podle tabulek, na snímcích
   45–49 oči i hlavu do středu a obě mrknutí na 0,4 · 0,85 · 1 · 0,7 · 0,3.
5. **Zkontrolujte krk.** Lidé na fóru Epicu hlásí, že se po otočení `head_ctrl` tvář nemusí otočit
   s tělem. Radí přidat do *Face_AnimBP* uzel *Layered Blend Per Bone* od kosti `neck_01`
   ([vlákno](https://forums.unrealengine.com/t/metahuman-control-rig-issue-with-face-rotation-in-sequencer/2144010)).
   Když se to nepodaří, nechte hlavu stát (ve skriptu `HEAD_YAW, HEAD_PITCH = 0.0, 0.0`) a hýbejte jen
   očima. Web s tím funguje stejně.

## 4. Zkouška, než pustíte všechno

Projděte v náhledu snímky **0, 8, 22, 36 a 47**:

- 0 se dívá **vlevo nahoru** a 8 **vpravo nahoru** z pohledu návštěvníka, 36 vlevo dolů.
  Když je to obráceně, ve skriptu přepněte `SIGN_…` na −1 a spusťte ho znovu.
- 22 se dívá přesně do kamery.
- 47 má obě oči úplně zavřené.
- Ramena, vlasy, světlo a pozadí jsou ve všech pěti snímcích na stejném místě.

## 5. Render (Movie Render Queue)

Zapněte plugin *Movie Render Queue*, pak Window → Cinematics → Movie Render Queue → **+ Render** →
vaše sekvence. V nastavení:

| Sekce | Nastavení |
| --- | --- |
| Export | **.png Sequence [8bit]**; výchozí .jpg odeberte |
| Output | Output Directory: prázdná složka, třeba `D:/render/gaze` |
| | File Name Format: `gaze.{frame_number}`, Zero Pad Frame Numbers: `4` |
| | Output Resolution: **1080 × 1350** |
| | Use Custom Playback Range: 0 až 50 (konec se už nepočítá, vznikne 0–49) |
| | Handle Frame Count: 0 |
| Anti-aliasing | Spatial Sample Count **16**, Temporal Sample Count **1**, Override Anti Aliasing zapnuto, metoda **None** |
| | Render Warm Up Frames zapnout, Engine Warm Up Count 60 |
| Game Overrides | Use LOD Zero zapnuté |
| Console Variables | `r.MotionBlurQuality` = 0, `r.HairStrands.Simulation` = 0 |

Temporal Sample Count musí zůstat 1. Víc vzorků by bralo i mezipolohy mezi dvěma pohledy a oči by se
rozmazaly. Poměr stran kamery (Filmback) nastavte také na 4 : 5, jinak vzniknou černé pruhy.

**Průhledné pozadí (nepovinné):** Project Settings → Engine → Rendering → **Alpha Output** zapnout,
ve scéně skrýt oblohu, mlhu a zadní plochu a u *Deferred Rendering* zapnout *Accumulator Includes Alpha*.
Na fóru jsou k alfě rozporné zkušenosti (vlákna k 5.5) a jemné vlasy bývají na okraji problém, takže jednobarevné
pozadí je jistější.

## 6. Na web

```sh
npm ci
npm run build:gaze -- "D:/render/gaze"
```

Skript zkontroluje počet, číslování a rozměry snímků a upozorní, když se mezi nimi pohnulo pozadí. Pak do
`public/gaze/` uloží:

| Soubor | Co to je | Nejvýš |
| --- | --- | --- |
| `gaze-l.webp` | atlas pro počítač, snímek 448 × 560 px | 1050 kB |
| `gaze-s.webp` | atlas pro telefon, snímek 320 × 400 px | 380 kB |
| `gaze-poster.webp` | statický snímek 22 | 70 kB |
| `manifest.json` | popis mřížky | |

Dohromady nejvýš 1,5 MB. Kvalita se sama sníží, aby se to vešlo. Návštěvník stáhne jen jeden atlas,
a to až když se k portrétu blíží. Složku `public/gaze/` dejte do pull requestu. Web si manifest najde
při buildu sám, nic dalšího se nepřepíná. Původní PNG do repozitáře nepatří.

Jiná mřížka: `--cols 7 --rows 5` (obě čísla lichá), barva pozadí: `--bg "#191D28"`.

## 7. Jak se to na webu chová

- **Počítač:** pohled jde za kurzorem s lehkým zpožděním. Po 1,8 s bez pohybu se vrátí na návštěvníka.
- **Telefon:** pohled jde za prstem. Bez dotyku se řídí polohou portrétu: dole na obrazovce se dívá
  nahoru k textu, uprostřed na návštěvníka, nahoře dolů. Senzory se nepoužívají a web o nic nežádá.
- **Mrkání** přichází v nepravidelných odstupech při pohledu vpřed. Do 5 s po posledním pohybu návštěvníka
  portrét utichne, protože nic na webu se nesmí samo hýbat déle (WCAG 2.2.2, `docs/animace.md`, bod 14).
- **Omezený pohyb, úspora dat, bez JavaScriptu:** statický snímek 22, atlas se nestahuje.
- Prolnutí a mrknutí berou doby z tokenů `--motion-state` a `--motion-small`.

Kód: `src/components/GazePortrait.astro`, `src/scripts/gaze.ts`. Testy: `tests/gaze.spec.ts`.

## Zdroje

- [ZenBlink na Fabu](https://www.fab.com/listings/15529319-feb1-4aaa-9b51-2e1a377c41e9) (podporované verze),
  [dokumentace ZenBlinku](https://plugins.zenblink.com/legacy/documentation/zenblink/),
  [changelog](https://plugins.zenblink.com/legacy/documentation/zenblink/changelog/)
- [MetaHuman 5.9: převod projektů](https://dev.epicgames.com/documentation/metahuman/metahuman-5-9-upgrade-scenarios-in-unreal-engine?lang=en-US),
  [poznámky k vydání](https://dev.epicgames.com/documentation/metahuman/metahuman-5-9-release-notes-in-unreal-engine?lang=en-US)
- [Movie Render Pipeline](https://dev.epicgames.com/documentation/unreal-engine/movie-render-pipeline-in-unreal-engine?lang=en-US),
  [nastavení kvality](https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-rendering-image-quality-settings-in-unreal-engine),
  [formáty exportu](https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-rendering-export-formats-in-unreal-engine)
- [Vlákno o průhledném pozadí v UE 5.5](https://forums.unrealengine.com/t/rendering-a-transparent-background-in-ue-5-5/2232750)
- [Vlákno o ovládání očí v Sequenceru](https://forums.unrealengine.com/t/metahuman-eye-aim-with-face-ctrl-rig-in-sequencer/730089)
- [Vlákno o exportu MetaHumana do glTF](https://forums.unrealengine.com/t/metahuman-to-gltf/226635): podle odpovědí
  licence použití mimo Unreal Engine nedovoluje. Závazné je znění [licence](https://www.unrealengine.com/eula/mhc).
