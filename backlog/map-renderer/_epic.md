---
epic: map-renderer
title: Map renderer
status: active
milestones: [M0, M1, M5.6, M6.2, later]
---

## Goal
A sharp, fast glyph map with fog of war that the player can follow, inspect and click.

## Scope
**In:**
- Canvas renderer and glyph atlas
- Fog and memory
- Camera modes
- Selection, hover and possession overlays
- GlyphTheme interface

**Out (later or elsewhere):**
- A tileset theme (later)

## Design refs
- `CLAUDE.md` §8: Map
- `docs/VISUAL-DESIGN.md` §4
- `docs/ARCHITECTURE.md` §8.2

## Items
- [x] [ETH-013 Canvas map renderer: glyph atlas, fog and camera follow](ETH-013-canvas-map-renderer.md)
- [x] [ETH-019 Map overlays: goal line, possession frame and hit flash](ETH-019-map-overlays-goal-possession-flash.md)
- [x] [ETH-381 Keep the map with the party when it changes floors](ETH-381-map-follows-the-party.md)
- [ ] [ETH-454 Scale Overlay.Ordered staircase checkmark halo to cell size in Fit mode](ETH-454-ordered-stair-checkmark-fit-mode-scaling.md)
- [x] [ETH-465 Hide resist and shield callouts for events out of the party's sight](ETH-465-unseen-resist-and-shield-callouts.md)
