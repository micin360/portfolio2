---
title: "EZMIDIStem"
description: "Splits a song into separate stems and turns them into MIDI."
did:
  - "Windows app development"
how: "EZMIDIStem splits a song into vocals, drums, bass, guitar, piano and other, and creates MIDI from each stem. It also detects the tempo and key, so the notes line up with the grid in a music program. Everything runs on your computer, without the cloud."
order: 103
types: [tools]
disciplines: []
tools: ["Python", "Demucs", "Basic Pitch"]
links:
  - label: "GitHub – micin360"
    url: https://github.com/micin360
---

It is written in Python; stem separation is handled by Demucs and MIDI conversion by Spotify Basic Pitch. It includes a preview with a player for both stems and MIDI, and files can be dragged straight into a DAW.
