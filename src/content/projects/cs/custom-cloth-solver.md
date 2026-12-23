---
title: "Bota z bublin"
description: "Animace boty složené z barevných a skleněných bublin, jaká se hodí jako poutač na produkt nebo krátké video na sítě."
did:
  - "Vlastní simulace v Geometry Nodes"
  - "Kolize bublin"
  - "Postupná změna materiálu"
  - "Materiály a render"
how: "Bubliny vznikají na povrchu boty a tlačí se na sebe. Simulaci jsem si postavil sám, nepoužil jsem hotovou. Barva se šíří dotykem: od první bubliny přechází na další."
order: 12
group: brands
types: [blender]
disciplines: [simulation, procedural]
tools: ["Blender", "Geometry Nodes", "Simulation Zone", "Shader Editor"]
thumbnail: /images/projects/custom-cloth-solver-1.webp
thumbnailSmall: /images/projects/custom-cloth-solver-1-thumb.webp
thumbnailAlt: "Shluk barevných a skleněných bublin ve tvaru boty"
videos:
  - url: https://youtu.be/o-Oj_g36Y68
    label: "Animace"
  - url: https://youtu.be/YFujh5txFxE
    label: "Náhled nodetree"
---

Spawn points on mesh → Empty object řídí polohu startovní bubliny → Cloth Solver – v Simulation zone každý frame nastavujeme velocitu objektů, polohy na začátku a konci simulace, každý bod se snaží udržet původní vzdálenost s jeho sousedy a zároveň provádím raycast pro detekci kolize s ostatními body; když nastane kolize, bod se vrací po negativní normále. Původní bublina při kolizi vertexem z jakékoliv jiné bubliny tomuto vertexu předává atribut zabarvení. Tento nově zabarvený vertex poté předává tento atribut svým kolegům ze stejné bubliny a vznikne efekt postupné změny materiálu – zapojen je i Shader editor.
