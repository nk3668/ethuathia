---
id: ETH-255
title: More dungeon layout families - mines, crypts, great halls, towns
type: feature
status: idea
priority: P3
milestone: later
epic: dungeon-gen
size: M
depends_on: [ETH-232, ETH-249, ETH-250]
created: 2026-12-10
updated: 2026-12-10
---

## Summary
A broader set of floor layout families beyond the caves, flooded halls and fortress of M5.5, each a generation step plus a floor-type def, for example mines with long shafts, crypts with rows of cells, a single great hall, and towns.

## Why
Nate (2026-12-10): strata could have distinct layouts, later is fine. M5.5 already tunes each floor type's parameters per stratum (see "Layout flavors" on [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html)); this adds new shapes.

## Acceptance criteria
- [ ] A short design pass picks the families worth building, which stratum or dungeon uses each, and what each needs from generation (connectivity, stairs, rooms for the encounter systems).
- [ ] Each chosen family is data on the GenStep pipeline with its own knobs, always connected, exploration and stuck detection working, and a smoke run per type.

## Notes
- Later; sized after the design pass. Also covers towns from `CLAUDE.md` section 6.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
