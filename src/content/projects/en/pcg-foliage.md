---
title: "Forest in morning mist"
description: "A forest landscape in Unreal Engine, the kind that works as an environment for a film, a game or a commercial."
did:
  - "Rules for placing vegetation"
  - "Terrain shape"
  - "Wind and rain"
  - "Colour grading"
how: "I do not place the vegetation by hand, it follows rules. Rocks keep their space clear and mushrooms grow only near certain plants. Wind moves the leaves and branches, and it rains in some of the shots. I finished the colours in DaVinci Resolve."
missingStep: "The terrain without vegetation goes here"
order: 1
group: games
types: [unreal]
disciplines: [environments, procedural]
tools: ["Unreal Engine 5", "PCG", "Niagara", "DaVinci Resolve"]
thumbnail: /images/projects/pcg-foliage-1.webp
thumbnailSmall: /images/projects/pcg-foliage-1-thumb.webp
thumbnailAlt: "Conifer forest in morning mist with sun rays"
gallery:
  - src: /images/projects/pcg-foliage-2.webp
    thumb: /images/projects/pcg-foliage-2-thumb.webp
    alt: "Rocky forest path between bushes and trees under a blue sky"
  - src: /images/projects/pcg-foliage-3.webp
    thumb: /images/projects/pcg-foliage-3-thumb.webp
    alt: "Dark forest with tall trees, portrait shot"
  - src: /images/projects/pcg-foliage-4.webp
    thumb: /images/projects/pcg-foliage-4-thumb.webp
    alt: "Vegetation in the rain with a wooden structure in the mist behind"
videos:
  - url: https://youtube.com/shorts/kmoKoBlQDMs
---

Landscape brushes – projecting heightmaps onto the landscape for a non-destructive workflow; scattering – along curves while sampling the surface normals; the scattered rocks also block foliage. Mushrooms spawn only near certain other foliage types.

All vegetation is placed procedurally; wind system in the shader – 2× WPO, combined for larger movements as well as leaf twitching.

Added a Niagara system for rain, exported as EXR, set up an OCIO profile, used an ACEScg workflow, graded in DaVinci.
