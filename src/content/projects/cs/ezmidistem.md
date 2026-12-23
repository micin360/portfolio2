---
title: "EZMIDIStem"
description: "Rozdělí skladbu na jednotlivé stopy a ze stop vytvoří MIDI."
did:
  - "Vývoj aplikace pro Windows"
how: "EZMIDIStem rozdělí skladbu na zpěv, bicí, basu, kytaru, piano a ostatní a z každé stopy vytvoří MIDI. Zjistí i tempo a tóninu, takže noty v hudebním programu sedí na mřížku. Všechno běží přímo v počítači, bez cloudu."
order: 103
types: [tools]
disciplines: []
tools: ["Python", "Demucs", "Basic Pitch"]
links:
  - label: "GitHub – micin360"
    url: https://github.com/micin360
---

Je napsaný v Pythonu; separaci stop obstarává Demucs, převod do MIDI Spotify Basic Pitch. Součástí je náhled s přehrávačem stop i MIDI a přetažení souborů přímo do DAW.
