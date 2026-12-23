---
title: "Bubble shoe"
description: "An animation of a shoe made of coloured and glass bubbles, the kind that works as a product teaser or a short social video."
did:
  - "Custom simulation in Geometry Nodes"
  - "Collisions between bubbles"
  - "Gradual material change"
  - "Materials and rendering"
how: "The bubbles appear on the surface of a shoe and push against each other. I built the simulation myself instead of using a ready-made one. The colour spreads by touch: from the first bubble to the next ones."
order: 12
group: brands
types: [blender]
disciplines: [simulation, procedural]
tools: ["Blender", "Geometry Nodes", "Simulation Zone", "Shader Editor"]
thumbnail: /images/projects/custom-cloth-solver-1.webp
thumbnailSmall: /images/projects/custom-cloth-solver-1-thumb.webp
thumbnailAlt: "A cluster of coloured and glass bubbles in the shape of a shoe"
videos:
  - url: https://youtu.be/o-Oj_g36Y68
    label: "Animation"
  - url: https://youtu.be/YFujh5txFxE
    label: "Node tree preview"
---

Spawn points on mesh → an Empty object controls the position of the starting bubble → Cloth Solver – in the Simulation Zone, every frame we set the velocity of the objects and the positions at the start and end of the simulation; each point tries to keep its original distance from its neighbours, and at the same time I perform a raycast to detect collisions with the other points; when a collision occurs, the point moves back along the negative normal. When the original bubble collides with a vertex from any other bubble, it passes a colouring attribute to that vertex. This newly coloured vertex then passes the attribute on to its fellow vertices in the same bubble, creating the effect of a gradual material change – the Shader Editor is involved as well.
