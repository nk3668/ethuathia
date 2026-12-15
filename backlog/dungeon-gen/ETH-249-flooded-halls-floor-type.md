---
id: ETH-249
title: Deep water terrain and the swimmer tag
type: feature
status: ready
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-006, ETH-229]
created: 2026-12-10
updated: 2026-12-14
---

## Summary
Add `terrain.deep_water` and the swimmer tag: how deep water looks, how it slows movement, and how routes and fleeing account for it. The flood generator and the flooded floors are ETH-313; the floor's native water monsters are ETH-314. Used by the Drowned Cisterns and the Black Fathoms.

## Why
`CLAUDE.md` section 6. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10); Decision 2: deep water slows movement only.

## Acceptance criteria
- [ ] `terrain.deep_water` (state terrain code 2, so old saves need no migration): walkable, a move into it costs double energy, no drowning and no item loss, does not block sight or shots. Glyph `≈` in `#2f6fb0` (use the two-wave canvas drawing and matching offline icon from ETH-254), tooltip, Codex text, a log line on first wade, and an entry in `docs/VISUAL-DESIGN.md`.
- [ ] Swimmer-tagged monsters ignore the cost; goal maps cost deep water at 3 (routes prefer dry ground), and fleeing counts it.
- [ ] Sim tests on fixed seeds with hand-built maps (a test-only swimmer def is fine until ETH-314); the Old Delve is unchanged (T0).

## Notes
- Page label "232b".

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Split with Nate: this item keeps the terrain, movement and swimmer tag; `gen.flood` and the floor defs moved to ETH-313; Nate added ~3 native water monsters as ETH-314. Size M, ready.
- 2026-12-14: Use the ETH-254 rendering contract in `docs/VISUAL-DESIGN.md` for `terrain.deep_water`. No system-font fallback.
