---
title: "PCG Foliage"
description: "Procedurally placed vegetation, landscape brushes, scattering along curves and a wind system in the shader."
order: 1
types: [unreal]
disciplines: [environments, procedural]
tools: ["Unreal Engine 5", "PCG", "Niagara", "DaVinci Resolve"]
tags: []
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
links: []
featured: true
---

Landscape brushes – projecting heightmaps onto the landscape for a non-destructive workflow; scattering – along curves while sampling the surface normals; the scattered rocks also block foliage. Mushrooms spawn only near certain other foliage types.

All vegetation is placed procedurally; wind system in the shader – 2× WPO, combined for larger movements as well as leaf twitching.

Added a Niagara system for rain, exported as EXR, set up an OCIO profile, used an ACEScg workflow, graded in DaVinci.
