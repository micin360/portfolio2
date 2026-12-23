# 3D modely na webu – jak je vyměnit

Na webu jsou tři místa pro 3D. Dokud v repozitáři není model, ukazuje každé místo
zástupný objekt napsaný v kódu (`src/three/scenes/`). Když model nahraješ, zobrazí se místo něj
se stejným světlem, odlesky, stínem a reakcí na kurzor.

| Místo     | Soubor                     | Kde na webu                         |
| --------- | -------------------------- | ----------------------------------- |
| `hero`    | `public/models/hero.glb`    | úvodní celoobrazovková scéna        |
| `feature` | `public/models/feature.glb` | výrazný objekt u textu uprostřed    |
| `outro`   | `public/models/outro.glb`   | klidná scéna u výzvy ke kontaktu    |

## Výměna krok za krokem

1. Vyexportuj model jako **binární glTF (`.glb`)** a zkomprimuj ho (viz níže).
2. Ulož ho přesně pod jménem z tabulky do `public/models/`.
3. Commitni a pushni do `main`. Po doběhnutí GitHub Actions (build + nasazení na Pages)
   se model na webu objeví místo zástupného objektu.
4. Zkontroluj ho na zkušební stránce **`/portfolio2/lab/3d/`**
   (https://micin360.github.io/portfolio2/lab/3d/). V pravém dolním rohu každého místa je štítek
   se stavem: `model` = načetl se tvůj soubor, `placeholder` = soubor chybí nebo ho nešlo
   načíst (důvod je v konzoli prohlížeče jako varování `[3d] …`).

Stránka zjišťuje existenci souboru **při buildu**. Soubor, který v repozitáři není, se v prohlížeči
vůbec nezkouší stahovat. Když model smažeš, vrátí se zástupný objekt.

## Osy, měřítko, umístění

- glTF má **+Y nahoru** a **+Z dopředu** (ke kameře). Blender to při exportu převede sám
  (volba *+Y Up* je ve výchozím stavu zapnutá): v Blenderu tedy Z nahoru a „předek“ modelu
  ve směru **−Y** (pohled *Front*, numerická 1).
- **Měřítko nehraje roli.** Model se po načtení změří (obalová koule), vycentruje do středu
  a přeškáluje tak, aby se vešel do rámu daného místa. Počátek (origin) ani jednotky nemusíš řešit.
- Natočení z modelu zůstává; scéna ho pak jen jemně natáčí za kurzorem a s posunem stránky
  (v rozsahu desítek stupňů), takže „předek“ by měl být vidět zepředu.
- Pod modelem je měkký kontaktní stín, sedí na spodní hranu obalového kvádru.

### Zvláštnost místa `hero`

- Když má `hero.glb` **dva a více objektů nejvyšší úrovně** (v Blenderu samostatné objekty
  bez společného rodiče, případně všechny pod jedním prázdným rodičem) a **nemá animace**,
  stane se každý objekt samostatným tělesem: kurzor/prst je odstrkuje a pružina je vrací
  na místo, kde jsou v modelu. Tak se dá postavit vlastní kompozice místo zástupných těles.
  Nech volné místo **vlevo dole**, kde je přes scénu jméno a titul (zástupná tělesa tam
  také nejsou).
- Když má jeden objekt nebo animace, chová se jako ostatní místa (celek se natáčí).
- Rám hero je široký (na šířku obrazovky); kompozice se přeškáluje tak, aby se vešla do
  zhruba 80 % šířky i výšky.

## Doporučené rozpočty

| Místo     | Trojúhelníky (celkem) | Velikost `.glb` | Textury                      |
| --------- | --------------------- | --------------- | ---------------------------- |
| `hero`    | do 150 000            | do 3 MB         | max. 2048 px, raději 1024 px |
| `feature` | do 100 000            | do 2,5 MB       | max. 2048 px                 |
| `outro`   | do 60 000             | do 1,5 MB       | max. 1024–2048 px            |

Web musí běžet i na telefonu, kde se všechna tři místa střídají. Hladké tvary (zkosené hrany,
subdivision) jsou dobré, ale aplikuj modifikátory a zbytečné dělení na rovných plochách sniž
(*Decimate → Planar*). Sdílej materiály, kde to jde – každý materiál je další draw call.

## Textury

- Formát **WebP** (podporovaný přímo, rozšíření `EXT_texture_webp`) nebo PNG/JPEG.
  KTX2/Basis zatím zapojené není.
- Rozlišení v mocninách dvou (1024, 2048). Barva (base color, emissive) v sRGB, ostatní mapy
  (normal, roughness/metalness, occlusion) lineárně – Blender to při exportu nastaví sám.
- Roughness + metalness v jedné textuře (G = roughness, B = metalness), jak to glTF chce.

## Komprese: Meshopt (ne Draco)

Web umí **Meshopt** (`EXT_meshopt_compression`, i s kvantizací `KHR_mesh_quantization`).
Dekodér **Draco** přibalený není, takže soubor komprimovaný Dracem se nenačte a zůstane
zástupný objekt. Postup:

**gltf-transform** (doporučeno, Node.js):

```sh
npx @gltf-transform/cli optimize vstup.glb public/models/hero.glb \
  --compress meshopt --texture-compress webp --texture-size 2048
```

Kontrola výsledku (počet trojúhelníků, velikost textur, použitá rozšíření):

```sh
npx @gltf-transform/cli inspect public/models/hero.glb
```

**Blender**: *File → Export → glTF 2.0*, formát *glTF Binary (.glb)*, zapnout *Apply Modifiers*,
v sekci *Compression* Draco **nezapínat**. Meshopt Blender neumí, výsledek proto ještě prožeň
příkazem `gltf-transform optimize` výše (nebo aspoň `npx @gltf-transform/cli meshopt vstup.glb výstup.glb`).

## Co se stane s materiály

- Materiály z modelu **zůstávají tak, jak jsou** (Principled BSDF → glTF PBR). Podporovaná jsou
  i rozšíření `KHR_materials_*`: clearcoat, transmission, volume (tloušťka skla), ior, specular,
  sheen, iridescence, emissive_strength, dispersion. Sklo tedy nastav v Blenderu přes
  *Transmission* a *Volume* (thickness).
- Osvětlení dodává web: procedurální studio (softboxy, modrý zadní pás, slabý růžový akcent)
  jako environment mapa + jedno směrové světlo. **Světla a kamery z `.glb` se ignorují.**
- Tone mapping je **AgX** (jako výchozí v Blenderu 4), výstup sRGB. Pro náhled v Blenderu
  tedy View Transform *AgX* a světlé, neutrální HDRI se softboxy dá podobný dojem.
- Animace v `.glb` se přehrávají ve smyčce (všechny klipy najednou). Při
  `prefers-reduced-motion` se ukáže jen první snímek.
- Pozadí scény je barva stránky pod místem (barva statického fallbacku v kontejneru, případně
  CSS proměnná `--slot-bg` na kontejneru), takže nemodeluj podlahu ani pozadí.

## Ověření

1. Po pushi počkej na zelený běh v záložce **Actions**.
2. Otevři `/portfolio2/lab/3d/` na počítači i telefonu: štítek musí ukazovat `model`,
   model musí být celý v rámu a v konzoli (počítač, F12) nesmí být varování `[3d] …`.
3. Projeď kurzorem a na telefonu prstem přes místo a posuň stránku – model se má plynule
   natáčet (u hero s více díly odstrkovat) a stránka se musí dát dotykem posouvat.
4. Zapni v systému „omezit pohyb“: místo má ukázat statický snímek.

Pozn.: na počítači bez grafické karty (softwarové WebGL, např. virtuální stroj nebo vypnutá
akcelerace v prohlížeči) se 3D záměrně nespouští a zůstane statický obsah stránky. Na zkušební
stránce jde vykreslení vynutit adresou `/portfolio2/lab/3d/?3d=software`, jen vybraná místa
přes `?slots=hero,outro`.

## Výkon na telefonu a měření

Každé místo volí úroveň kvality podle zařízení (štítek je v atributu `data-slot-quality`
kontejneru a v přehledu `?perf=1`):

| Úroveň    | DPR (start / strop) | Sklo                                                          | Snímky                     | Tělesa v hero |
| --------- | ------------------- | ------------------------------------------------------------- | -------------------------- | ------------- |
| `desktop` | 2 / 2               | transmise (lom světla) u všeho skla                            | podle displeje             | 26            |
| `touch`   | 1,25 / 1,5          | transmise jen u uzlu ve feature (poloviční rozlišení), ostatní sklo levné: odlesky prostředí + fresnel | max. 60, při posunu stránky 30 | 20 |
| `… low`   | max. 1,25           | na dotyku všude levné sklo, na počítači jako `touch`             | jako výše                  | 16            |

- **Spouštění** je rozdělené do krátkých kroků (kontext WebGL, studio, geometrie, shadery,
  zahřívací snímek, vložení canvasu). Každý krok běží ve vlastní úloze, až stránka nejede
  a hlavní vlákno má volnou chvíli, a nikdy souběžně s krokem jiného místa.
- **Shadery** se kompilují předem (s `KHR_parallel_shader_compile` mimo hlavní vlákno),
  včetně variant pro průchod transmise. Canvas se ukáže až po zahřívacím snímku.
- **Snímek** se kreslí jen u místa ve viewportu. Poloha místa se nečte v každém snímku:
  ukládá se a obnovuje z `IntersectionObserver`, `ResizeObserver` a pasivního posluchače `scroll`.
- **Adaptivní DPR**: při pomalých snímcích se rozlišení sníží (na dotyku po 20 snímcích,
  po třech výrazně pomalých snímcích hned), při rezervě se zase zvýší.
- Model (`.glb`) se sklem s transmisí dostane na telefonu transmisi v polovičním rozlišení.
  Na telefonu proto šetři hlavně se skleněnými materiály a počtem objektů se sklem.

### Přehled `?perf=1`

`/portfolio2/lab/3d/?perf=1` ukáže u každého místa velkým písmem:

- **FPS** – vykreslené snímky za poslední sekundu (`(posun)` = právě se posouvá stránka),
- **snímek ø / p95** – průměr a 95. percentil intervalu mezi snímky v ms; **CPU** – kolik z toho
  zabral JavaScript a příprava snímku,
- **DPR** – aktuální poměr pixelů a strop,
- úroveň kvality (`desktop`, `touch`, případně `low`),
- **dlouhé úlohy** – úlohy hlavního vlákna nad 50 ms během spouštění místa (od `mountSlot`
  do prvního snímku; mohou do nich spadat i kroky jiných míst) a celkem na stránce
  (jen Chrome, jiné prohlížeče je nehlásí),
- **start → 1. snímek** – ms od `mountSlot` do prvního viditelného snímku; pod tím menším
  písmem délky jednotlivých kroků spouštění.

Úroveň pro telefon jde na počítači porovnat přes `?quality=touch` (a naopak `?quality=desktop`).
Bez `?perf=1` se přehled ani jeho kód nenačítá.

## Licence

Zástupné objekty, studio (environment) i veškerý kód v `src/three/` jsou napsané pro tento web
od nuly. Používá se jen knihovna three.js a její doplňky (`GLTFLoader`, `RoundedBoxGeometry`,
dekodér Meshopt) pod licencí MIT. Žádná HDRI, textury ani modely třetích stran.
