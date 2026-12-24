---
title: "Kočka z paprsků"
description: "Kočka vykreslená z jemných paprsků, hodí se jako vizuál pro značku, k hudbě nebo jako pozadí."
did:
  - "Modelování podle referencí"
  - "Systém paprsků v Geometry Nodes"
  - "Přizpůsobení paprsků tvaru modelu"
  - "Tři podoby jednoho motivu"
how: "Kočku jsem vymodeloval podle referencí. Uprostřed modelu je plocha, ze které vysílám paprsky. Tam, kde narazí na model, se přizpůsobí jeho tvaru. Výsledkem jsou tři obrázky: protahující se kočka, detail hlavy a verze z bodů na modrém pozadí."
missingStep: "Sem přijde model kočky bez paprsků"
order: 22
group: brands
types: [blender]
disciplines: [procedural, modelling]
tools: ["Blender", "Geometry Nodes"]
thumbnail: /images/projects/cat-2.webp
thumbnailSmall: /images/projects/cat-2-thumb.webp
thumbnailAlt: "Protahující se kočka z modrozelených paprsků na tmavém pozadí"
gallery:
  - src: /images/projects/cat-1.webp
    thumb: /images/projects/cat-1-thumb.webp
    alt: "Hlava kočky z jemných modrozelených paprsků, detail"
  - src: /images/projects/cat-3.webp
    thumb: /images/projects/cat-3-thumb.webp
    alt: "Protahující se kočka z bodů na modrém pozadí"
---

Zapojeny dva objekty – model kočky a plane, která je umístěna v polovině modelu kočky. Vysílám paprsky z povrchu plochy, poté upravuji pozici těch, které mají kolizi s modelem kočky za ní.
