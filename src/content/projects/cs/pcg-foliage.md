---
title: "Les v ranní mlze"
description: "Lesní krajina v Unreal Enginu, jaká se hodí jako prostředí pro film, hru nebo reklamu."
did:
  - "Pravidla pro rozmístění vegetace"
  - "Tvar terénu"
  - "Vítr a déšť"
  - "Color grading"
how: "Vegetaci nerozmisťuju ručně, ale podle pravidel. Kameny si drží volné místo a houby rostou jen u určitých rostlin. Vítr hýbe listy i větvemi a v části záběrů prší. Barvy jsem doladil v DaVinci Resolve."
missingStep: "Sem přijde terén bez vegetace"
order: 1
group: games
types: [unreal]
disciplines: [environments, procedural]
tools: ["Unreal Engine 5", "PCG", "Niagara", "DaVinci Resolve"]
thumbnail: /images/projects/pcg-foliage-1.webp
thumbnailSmall: /images/projects/pcg-foliage-1-thumb.webp
thumbnailAlt: "Jehličnatý les v ranní mlze se slunečními paprsky"
gallery:
  - src: /images/projects/pcg-foliage-2.webp
    thumb: /images/projects/pcg-foliage-2-thumb.webp
    alt: "Kamenitá lesní cesta mezi keři a stromy pod modrou oblohou"
  - src: /images/projects/pcg-foliage-3.webp
    thumb: /images/projects/pcg-foliage-3-thumb.webp
    alt: "Temný les s vysokými stromy, záběr na výšku"
  - src: /images/projects/pcg-foliage-4.webp
    thumb: /images/projects/pcg-foliage-4-thumb.webp
    alt: "Vegetace v dešti, v mlze v pozadí dřevěná stavba"
videos:
  - url: https://youtube.com/shorts/kmoKoBlQDMs
---

Landscape brushes – projectování heightmaps na landscape pro nedestruktivní workflow; scattering – okolo křivek, zároveň samplování normál povrchu, scatterované kameny zároveň blokují foliage. Houby spawnují pouze v blízkosti určitých jiných typů foliage.

Veškerá vegetace umístěna procedurálně; wind system v shaderu – 2x WPO, kombinuji pro větší pohyby a zároveň twitching listů.

Přidán Niagara system pro déšť, exportováno jako EXR, nastaven OCIO profil, použit ACEScg workflow, gradováno v DaVinci.
