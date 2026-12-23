---
title: "Flying cards"
description: "An animation of playing cards rearranging into a grid, a fit for presenting a set of products."
did:
  - "Animation in Geometry Nodes"
  - "Card paths and rotation"
how: "Every card has its own image, a starting position and a place in the grid. The animation blends smoothly between the two. The cards can fly randomly or, for example, by colour."
order: 9
types: [blender]
disciplines: [procedural]
tools: ["Blender", "Geometry Nodes"]
thumbnail: /images/projects/cards-tuck-out-1.webp
thumbnailSmall: /images/projects/cards-tuck-out-1-thumb.webp
thumbnailAlt: "Playing cards flying over a grey background"
portrait: true
videos:
  - url: https://youtube.com/shorts/nCSY4fUIgII
---

An image with all the cards → array → assign each card its texture, separate → collection → grid; sample the position of the collection and of the grid points and blend between them. Separate XYZ for position and rotation so the trajectory can be adjusted. Index sampling – the cards can fly either randomly or, for example, by colour.
