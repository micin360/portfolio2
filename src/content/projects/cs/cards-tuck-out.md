---
title: "Létající karty"
description: "Animace hracích karet, které se přeskládají do mřížky, hodí se pro představení sady produktů."
did:
  - "Animace v Geometry Nodes"
  - "Dráhy a natočení karet"
how: "Každá karta má svůj obrázek, výchozí polohu a místo v mřížce. Animace mezi oběma polohami plynule přechází. Karty můžou létat náhodně, nebo třeba podle barvy."
order: 9
types: [blender]
disciplines: [procedural]
tools: ["Blender", "Geometry Nodes"]
thumbnail: /images/projects/cards-tuck-out-1.webp
thumbnailSmall: /images/projects/cards-tuck-out-1-thumb.webp
thumbnailAlt: "Hrací karty létající nad šedým pozadím"
portrait: true
videos:
  - url: https://youtube.com/shorts/nCSY4fUIgII
---

Obrázek se všemi kartami → array → přiřadit každé kartě její texturu, rozdělit → collection → grid, samplovat pozici kolekce a bodů na mřížce, prolínat mezi nimi. Separate XYZ pro pozici a rotaci pro možnost úpravy trajektorie. Index sampling – karty můžou létat buď náhodně, nebo podle např. barvy.
