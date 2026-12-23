---
title: "EZMIDIStem"
description: "Rozdělí skladbu na jednotlivé stopy a ze stop vygeneruje MIDI."
order: 103
types: [tools]
disciplines: []
tags: []
tools: ["Python", "Demucs", "Basic Pitch"]
thumbnail: /images/projects/ezmidistem.svg
thumbnailAlt: "Zástupný náhled projektu EZMIDIStem"
gallery:
  - src: /images/projects/ezmidistem-1.svg
    alt: "Zástupný obrázek z galerie EZMIDIStem 1"
  - src: /images/projects/ezmidistem-2.svg
    alt: "Zástupný obrázek z galerie EZMIDIStem 2"

links:
  - label: "GitHub – micin360"
    url: https://github.com/micin360
featured: false
---

EZMIDIStem rozdělí skladbu na stopy (zpěv, bicí, basa, kytara, piano, ostatní) a z každé stopy vygeneruje MIDI. Zároveň zjistí tempo a tóninu, takže noty v DAW sedí na mřížku.

Běží lokálně ve Windows bez cloudu. Je napsaný v Pythonu; separaci stop obstarává Demucs, převod do MIDI Spotify Basic Pitch. Součástí je náhled s přehrávačem stop i MIDI a přetažením souborů přímo do DAW.
