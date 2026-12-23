---
title: "Custom Cloth solver"
description: "Vlastní cloth solver v Simulation zone s detekcí kolizí a postupným šířením materiálu mezi bublinami."
order: 12
types: [blender]
disciplines: [simulation, procedural]
tools: ["Blender", "Geometry Nodes", "Simulation Zone", "Shader Editor"]
tags: []
thumbnail: /images/projects/custom-cloth-solver-1.webp
thumbnailSmall: /images/projects/custom-cloth-solver-1-thumb.webp
thumbnailAlt: "Shluk barevných a skleněných bublin ve tvaru boty"
gallery: []
videos:
  - url: https://youtu.be/o-Oj_g36Y68
    label: "Animace"
  - url: https://youtu.be/YFujh5txFxE
    label: "Náhled nodetree"
links: []
featured: true
---

Spawn points on mesh → Empty object řídí polohu startovní bubliny → Cloth Solver – v Simulation zone každý frame nastavujeme velocitu objektů, polohy na začátku a konci simulace, každý bod se snaží udržet původní vzdálenost s jeho sousedy a zároveň provádím raycast pro detekci kolize s ostatními body; když nastane kolize, bod se vrací po negativní normále. Původní bublina při kolizi vertexem z jakékoliv jiné bubliny tomuto vertexu předává atribut zabarvení. Tento nově zabarvený vertex poté předává tento atribut svým kolegům ze stejné bubliny a vznikne efekt postupné změny materiálu – zapojen je i Shader editor.
