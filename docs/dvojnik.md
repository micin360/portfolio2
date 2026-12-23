# Digitální dvojník v úvodu: jak připravit model

V úvodu je teď statický render. Jakmile v repozitáři přibude soubor **`public/models/twin.glb`**,
vykreslí se přes něj živá hlava ve 3D: dívá se za kurzorem nebo prstem, mrká, u výzvy ke kontaktu
zvedne obočí a na ní se usměje. Web nic dalšího nepotřebuje, soubor pozná sám při sestavení.

**Co je ověřené:** web, kontrola souboru a komprese (krok 6 a 7) se zkouší při každé změně na GitHubu
s náhradní hlavou vyrobenou v kódu. **Postup v Unrealu, Blenderu a Marvelous Designeru zatím nikdo
neprošel.** Co je jen z dokumentace, z fór nebo z výsledků hledání, má značku **[neověřeno]**.
Se skutečnou hlavou se zatím neviděl ani vzhled: světlo, kůže a vlasy možná bude potřeba doladit.

## 0. Než začnete

### Co do repozitáře nepatří

Repozitář i web jsou veřejné. **Cokoli v nich je, si může kdokoli stáhnout**, `twin.glb` také.

- Nahrávejte jen zjednodušený model podle tohoto návodu.
- Nikdy nenahrávejte plný MetaHuman, sken, fotky ke skenu, soubory `.uasset`, `.dna`, `.fbx`, `.blend`,
  `.zprj` ani textury v plném rozlišení. Ani na chvíli a ani do vedlejší větve: z historie gitu se
  smazaný soubor dá vytáhnout.
- Pracovní soubory mějte ve složce mimo repozitář.

### Licence

Před zveřejněním si potvrďte licenci pro použití MetaHumana mimo Unreal Engine: přihlaste se na
**[metahuman.com/license](https://www.metahuman.com/license)** a přečtěte si aktuální znění. Bez
přihlášení stránka přečíst nejde, takže v tomto návodu její obsah ověřený není. **[neověřeno]**
Hledejte odpověď na tyto otázky:

1. Smí se MetaHuman použít v jiném programu než Unreal Engine, tady ve three.js na webu?
2. Smí být na webu jako **3D model, který si návštěvník může stáhnout**, ne jen jako obrázek nebo video?
3. Platí to i pro vlasy a vousy z knihovny MetaHumana, i když jsou zapečené do textury?

Dokud odpověď neznáte, model nezveřejňujte. Statický render zůstane na místě.

## 1. Co má vzniknout

Jeden soubor `twin.glb`:

| Co | Limit |
| --- | --- |
| velikost souboru | nejvýš 3 MB |
| trojúhelníky celkem | do 60 000 |
| textury | WebP, delší strana nejvýš 1024 px |
| komprese | Meshopt (Draco web neumí) |

Web zatím neumí textury KTX2, proto WebP.

### Klouby

Kosti nebo prázdné uzly s těmito jmény (na velikosti písmen nezáleží):

| Jméno | Co to je | Pod čím visí |
| --- | --- | --- |
| `neck_01` (nebo `neck`) | krk | cokoli |
| `neck_02` | druhý krční obratel, nepovinný | `neck_01` |
| `head` | hlava | krk |
| `eye_L` (nebo `FACIAL_L_Eye`) | **levé oko postavy**, tedy vpravo, když na ni koukáte | `head` |
| `eye_R` (nebo `FACIAL_R_Eye`) | pravé oko postavy | `head` |

Střed kloubu oka musí být přesně ve středu oční koule, jinak bude oko při pohledu vyjíždět z důlku.
Kloub nesmí být sám povrch (mesh), povrch na něj jen navažte.

### Tvary obličeje

Názvy ARKit, v Blenderu jako shape keys:

- **potřebné:** `eyeBlinkLeft`, `eyeBlinkRight`, `mouthSmileLeft`, `mouthSmileRight`, `browInnerUp`,
  `browOuterUpLeft`, `browOuterUpRight`
- **nepovinné** (víčka jdou s pohledem): `eyeLookUpLeft`, `eyeLookUpRight`, `eyeLookDownLeft`,
  `eyeLookDownRight`, `eyeLookInLeft`, `eyeLookInRight`, `eyeLookOutLeft`, `eyeLookOutRight`

Ostatní tvary smažte, každý zvětšuje soubor. Když nějaký chybí, web nespadne, jen tu věc neumí.
Kontrola v kroku 7 ale chybějící potřebný tvar ohlásí jako chybu.

### Jména materiálů

Podle jména web pozná, jak se má povrch chovat:

| Ve jméně je | Povrch |
| --- | --- |
| `hair`, `beard`, `brow`, `lash`, `stubble`, `groom` | vlasy, vousy, obočí, řasy |
| `eye`, `iris`, `sclera`, `cornea` | oči: hladké, s odleskem |
| `skin`, `face`, `head`, `neck`, `body` | kůže s měkkým přechodem do stínu |
| cokoli jiného, třeba `cloth_hoodie` | nechá se tak, jak je |

Oblečení proto nepojmenovávejte třeba `body_hoodie`, web by ho svítil jako kůži.

### Výřez

Hlava, krk a ramena. Model veďte **aspoň 40 cm pod oči**, na počítači je vidět až tam, a uřízněte
ho rovně. Dívá se dopředu, ústa zavřená, výraz neutrální. Na měřítku a poloze nezáleží.

## 2. Export z Unrealu

Pro UE 5.6 nebo novější, kde se MetaHuman skládá přímo v editoru. Pracujte v kopii projektu.

1. Otevřete svého MetaHumana v MetaHuman Creatoru v editoru a dokončete ho (*Assembly*). **[neověřeno]**
2. V nabídce exportu jsou podle
   [dokumentace Epicu](https://dev.epicgames.com/documentation/metahuman/metahuman-creator-export-tool-in-unreal-engine?lang=en-US)
   čtyři možnosti: *DCC Export*, *Geometry Export*, *DNA Export* a *Materials Export*. Do Blenderu míří
   **DCC Export**: uloží soubory `.dna` hlavy a těla a textury `.png`. Zaškrtněte *Bake Makeup* a
   vyberte složku mimo repozitář. Dokumentace neuvádí, od které verze Unrealu možnosti platí, a
   vlasy nezmiňuje. **[neověřeno v editoru]**
3. Tvary obličeje jsou nejtěžší část. Od UE 5.7 prý běžný export obličeje do FBX dá jen model bez
   tvarů. **[neověřeno]** Možnosti, žádnou jsme nezkoušeli:
   - [BlendShapeExporterV2](https://forums.unrealengine.com/t/community-tutorial-blendshapeexporterv2-convert-dna-to-arkit-52-or-metahuman-blendshapes/2688321):
     komunitní nástroj, který má z `.dna` vyrobit 52 tvarů ARKit. **[neověřeno]**
   - [MetaHuman Optimizer – ARKit52 Export](https://www.fab.com/listings/d8372d7b-ac3a-443a-88a4-10f48307e2ed):
     placený doplněk na Fabu pro UE 5.7 a 5.8, ukládá 52 póz a v Blenderu je skriptem spojí. Podporu
     UE 5.9 si před koupí ověřte. **[neověřeno]**
   - [Export Metahuman as glTF + ARKit](https://www.fab.com/listings/88fa82af-3210-42e1-81f0-9a613da436ef):
     doplněk na Fabu, má exportovat hlavu rovnou do glTF s tvary. **[neověřeno]**
   - Ručně: v Blenderu vymodelujte sedm potřebných tvarů sami. Jsou to jemné posuny, na web stačí.
4. Když export nabízí víc úrovní detailu (LOD), vezměte některou nižší, ne LOD 0. Se shape keys se
   síť dodatečně zjednodušuje špatně (krok 3).

## 3. Blender: síť, klouby, tvary

1. Naimportujte hlavu a tělo. Uložte `.blend` mimo repozitář.
2. **Smažte, co nebude vidět:** zuby, jazyk, vnitřek úst, tělo pod oblečením a pod výřezem.
   Průhledné pomocné vrstvy kolem očí (slzy, stín víčka) smažte také, web má vlastní odlesk.
3. **Rozpočet trojúhelníků** (návrh): obličej a krk 20 000, oči 2 × 1 500, vlasy, vousy, obočí a řasy 15 000,
   oblečení 15 000. Počet ukáže *Viewport Overlays → Statistics*.
4. **Zjednodušení:** modifikátor (třeba *Decimate*) nejde aplikovat na síť, která má shape keys.
   Zjednodušte tedy síť ještě před přidáním tvarů, nebo rovnou začněte nižší úrovní detailu. Kolem
   očí a úst nechte síť hustší.
5. **Tvary:** nechte jen potřebné, přejmenujte je přesně podle tabulky a zkuste každý na hodnotě 1.
   `eyeBlink*` musí oko opravdu zavřít.
6. **Klouby:** nejjednodušší je nová kostra (*Armature*) s pěti kostmi: `root` → `neck_01` → `head` →
   `eye_L` a `eye_R`. Kost začíná tam, kde se má část otáčet: krk u klíčních kostí, hlava pod lebkou,
   oko ve středu oční koule.
7. **Váhy:** oči celé na svou kost, vlasy, vousy a obličej na `head`, krk plynulý přechod z `head`
   do `neck_01` a dál do `root`, ramena a oblečení na `root`. V *Pose Mode* zkuste hlavu otočit o 25° do stran:
   krk se nesmí zlomit ani projít límcem. Pak pózu vraťte (*Clear Transform*).

## 4. Blender: vlasy, vousy, oblečení, textury

1. **Vlasy a vousy z MetaHumana jsou vlákna**, ta na web nejdou.
   - Strniště a velmi krátké vlasy **zapečte do barvy kůže** (*Cycles → Bake*, *Selected to Active*).
     Nejlevnější a v bočním světle stačí.
   - Delší vlasy, horní okraj vousů, obočí a řasy udělejte jako **karty**: ploché pásky s texturou
     vlasů, která má průhlednost (alfu). Stačí 1 až 3 vrstvy.
   - MetaHuman mívá pro nižší úrovně detailu karty hotové, zkuste je použít. **[neověřeno]**
2. **Oblečení z Marvelous Designeru:** exportujte svoji mikinu nebo bundu s jednoduchou vrstvou
   (*Thin*) a svařenými švy (*Weld*). **[neověřeno, názvy voleb se podle verze liší]** V Blenderu ji zjednodušte
   (*Decimate*, *Remesh*), uřízněte pod výřezem a detail záhybů zapečte z původní sítě do normálové
   mapy. Loga cizích značek na oblečení nenechávejte.
3. **Textury:** barva, normála a drsnost. Návrh velikostí: obličej 1024 px, vlasy 1024 px, oblečení
   1024 px, oči 512 px. Materiály ať mají jen *Principled BSDF* s napojenými texturami, jiné uzly se do
   glTF nepřenesou.
4. **Světlo do textur nezapékejte**, dodá ho web: teplé boční zprava a modrá linka zezadu.

## 5. Export GLB z Blenderu

Nejdřív aplikujte modifikátory na sítích bez tvarů, kromě *Armature*. Pak vyberte jen kostru a sítě a
*File → Export → glTF 2.0*. **[neověřeno: názvy voleb se podle verze Blenderu liší]**

| Volba | Nastavení |
| --- | --- |
| Format | *glTF Binary (.glb)* |
| Include | *Selected Objects* zapnout, kamery a světla vypnout |
| Transform | *+Y Up* zapnout |
| Mesh | *UVs* a *Normals* zapnout, *Apply Modifiers* vypnout (mohlo by zahodit tvary) |
| Shape Keys | zapnout i s normálami |
| Skinning | zapnout |
| Animation | vypnout |
| Compression (Draco) | **vypnout** |

Uložte třeba jako `twin-export.glb` mimo repozitář.

## 6. Zmenšení textur a komprese

Potřebujete jen [Node.js](https://nodejs.org) 24 nebo novější. V PowerShellu ve složce se souborem:

```sh
npx @gltf-transform/cli resize twin-export.glb t1.glb --width 1024 --height 1024
npx @gltf-transform/cli webp t1.glb t2.glb
npx @gltf-transform/cli meshopt t2.glb twin.glb
```

Příkaz `optimize` nepoužívejte: slučuje uzly a může zahodit jména, podle kterých web hledá hlavu a oči.

## 7. Kontrola souboru

Ve složce repozitáře:

```sh
node scripts/check-twin.mjs C:\cesta\k\twin.glb
```

Skript vypíše velikost, trojúhelníky, textury a všechno, co chybí. Musí skončit řádkem `check:twin: OK`.
Stejná kontrola běží na GitHubu u každé změny a vadný model nepustí.

| Hláška | Co s tím |
| --- | --- |
| Soubor má … MB | menší textury, méně tvarů, nižší `--quality` u příkazu `webp` |
| Model má … trojúhelníků | zjednodušit vlasy a oblečení |
| Chybí levé oko… | přejmenovat kost podle kroku 1 |
| … je přímo povrch | místo objektu použít kost nebo prázdný uzel a povrch na něj navázat |
| Chybí tvary obličeje | přejmenovat shape keys; zkontrolovat *Shape Keys* při exportu |
| Chybí komprese Meshopt | poslední příkaz z kroku 6 |

## 8. Vyzkoušení před zveřejněním

1. Otevřete **https://micin360.github.io/portfolio2/lab/twin/**. Stránka není v navigaci ani ve
   vyhledávačích a dokud na webu model není, ukazuje náhradní hlavu.
2. Vyberte svůj `twin.glb` v poli **„Vyzkoušet model z počítače“**. Soubor se nikam neposílá.
3. Zkontrolujte:
   - pod tlačítky je „Všechny klouby a tvary jsou na místě“;
   - oči jdou za kurzorem na správnou stranu a nevyjíždějí z důlků, hlava se dotočí za nimi;
   - *Mrknout* zavře oči celé, *Úsměv* a *Obočí* vypadají přirozeně;
   - u límce ani pod vlasy není díra a dole není vidět uříznutý okraj.
4. **Nový statický render:** tlačítko *Uložit snímek pro úvod* stáhne `twin-render.webp` (1024 × 1024 px,
   průhledné pozadí) z vašeho modelu. Když jím nahradíte dnešní render, přechod na 3D sedne úplně
   přesně. Snímek je z prohlížeče, takže bude jednodušší než dnešní render z Unrealu.
5. Když chcete nechat dnešní render, zapněte *Překryv s renderem* a posuvníky srovnejte hlavu s obrázkem.
   Řádek `frame: { … }` pod nimi si zkopírujte.

## 9. Kam soubory nahrát

Vše v jedné větvi a v jednom PR:

1. `public/models/twin.glb`
2. buď nový `public/images/twin-render.webp` a v `src/lib/twin.ts` u `TWIN_RENDER`:
   `width: 1024, height: 1024, frame: TWIN_LIVE`, **nebo** jen zkopírovaný řádek `frame: { … }`
3. počkat na zelenou kontrolu a sloučit; sloučením se model zveřejní

Vrácení zpět: smažte `public/models/twin.glb` a vraťte `twin-render.webp` i `src/lib/twin.ts`. Web se
vrátí ke statickému renderu, soubor ale zůstane v historii gitu.

## Kdy zůstane jen statický render

- v systému je zapnutý omezený pohyb,
- prohlížeč nemá WebGL 2 s grafickou kartou nebo má zapnutou úsporu dat,
- model se nepodaří načíst nebo grafická karta během prohlížení vypadne.

## Kde co je v kódu

| Soubor | Co dělá |
| --- | --- |
| `src/three/twin/contract.ts` | jména kloubů, tvarů a materiálů, rozpočet |
| `src/three/twin/behavior.ts` | pohled, dotáčení hlavy, mrkání, výraz a jejich rozsahy |
| `src/three/twin/look.ts` | světla, kůže, oči, vlasy |
| `src/three/twin/stage.ts` | vykreslování, vstup z myši a prstu, přechod z renderu |
| `src/lib/twin.ts` | statický render a poloha hlavy v něm |
| `scripts/check-twin.mjs` | kontrola souboru |
