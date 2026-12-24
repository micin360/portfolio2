---
title: "LINES"
description: "A typographic experiment with the word LINES, the kind that fits titles, a poster or event visuals."
did:
  - "Typography"
  - "Line generator in Geometry Nodes"
  - "Four variations"
how: "I cut the word into two halves and joined them with lines. A switch decides whether the lines run randomly or from letter to letter. The gallery shows the other variations."
missingStep: "The word cut into halves goes here"
order: 8
group: brands
types: [blender]
disciplines: [procedural, typography]
tools: ["Blender", "Geometry Nodes"]
thumbnail: /images/projects/geo-nodes-booleans-3.webp
thumbnailSmall: /images/projects/geo-nodes-booleans-3-thumb.webp
thumbnailAlt: "The word LINES with halves joined by vertical wavy lines"
gallery:
  - src: /images/projects/geo-nodes-booleans-1.webp
    thumb: /images/projects/geo-nodes-booleans-1-thumb.webp
    alt: "The word LINES with letter halves joined by a dense tangle of lines"
  - src: /images/projects/geo-nodes-booleans-2.webp
    thumb: /images/projects/geo-nodes-booleans-2-thumb.webp
    alt: "The word LINES with halves joined by slanted wavy lines"
  - src: /images/projects/geo-nodes-booleans-4.webp
    thumb: /images/projects/geo-nodes-booleans-4-thumb.webp
    alt: "The word LINES with halves joined by crossing lines"
---

GeoNodes – String to Curves; Curve to Mesh; Mesh Boolean – I split the text mesh into two halves with a cube, then duplicate one of the halves and delete all overlapping vertices from the duplicate; I turn the resulting group of middle points into a curve, which I then resample and pin its points to the vertices of the text halves. A switch was added to the Group Input that toggles whether the connections are random or from letter to letter.
