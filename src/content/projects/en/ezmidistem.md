---
title: "EZMIDIStem"
description: "Splits a song into separate stems and generates MIDI from them."
order: 103
types: [tools]
disciplines: []
tags: []
tools: ["Python", "Demucs", "Basic Pitch"]
thumbnail: /images/projects/ezmidistem.svg
thumbnailAlt: "Placeholder preview of EZMIDIStem"
gallery:
  - src: /images/projects/ezmidistem-1.svg
    alt: "Placeholder EZMIDIStem gallery image 1"
  - src: /images/projects/ezmidistem-2.svg
    alt: "Placeholder EZMIDIStem gallery image 2"

links:
  - label: "GitHub – micin360"
    url: https://github.com/micin360
featured: false
---

EZMIDIStem splits a song into stems (vocals, drums, bass, guitar, piano, other) and generates MIDI from each stem. It also detects the tempo and key, so the notes line up with the grid in a DAW.

It runs locally on Windows without the cloud. It is written in Python; stem separation is handled by Demucs and MIDI conversion by Spotify Basic Pitch. It includes a preview with a player for both stems and MIDI, and files can be dragged straight into a DAW.
