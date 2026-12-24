---
title: "LINES"
description: "Typografický experiment se slovem LINES, jaký se hodí pro titulky, plakát nebo vizuál akce."
did:
  - "Typografie"
  - "Generátor čar v Geometry Nodes"
  - "Čtyři varianty"
how: "Slovo jsem rozřízl na dvě poloviny a ty spojil čarami. Přepínačem volím, jestli čáry vedou náhodně, nebo od písmene k písmenu. V galerii jsou další varianty."
missingStep: "Sem přijde nápis rozříznutý na poloviny"
order: 8
group: brands
types: [blender]
disciplines: [procedural, typography]
tools: ["Blender", "Geometry Nodes"]
thumbnail: /images/projects/geo-nodes-booleans-3.webp
thumbnailSmall: /images/projects/geo-nodes-booleans-3-thumb.webp
thumbnailAlt: "Nápis LINES, poloviny spojené svislými zvlněnými čarami"
gallery:
  - src: /images/projects/geo-nodes-booleans-1.webp
    thumb: /images/projects/geo-nodes-booleans-1-thumb.webp
    alt: "Nápis LINES, poloviny písmen spojené hustou změtí čar"
  - src: /images/projects/geo-nodes-booleans-2.webp
    thumb: /images/projects/geo-nodes-booleans-2-thumb.webp
    alt: "Nápis LINES, poloviny spojené šikmými zvlněnými čarami"
  - src: /images/projects/geo-nodes-booleans-4.webp
    thumb: /images/projects/geo-nodes-booleans-4-thumb.webp
    alt: "Nápis LINES, poloviny spojené křížícími se čarami"
---

GeoNodes – String to Curves; Curve to mesh; Mesh Boolean – krychlí rozdělím text mesh na dvě poloviny, poté jednu z polovin duplikuji a z duplikátu smažu všechny překrývající se vertexy; vzniklou skupinu prostředních bodů změním na křivku, tu potom resampluji a připínám její body na vertexy z polovin nápisu. Do Group input přidán switch, kterým měním, jestli jsou spojení random, nebo z písmene do písmene.
