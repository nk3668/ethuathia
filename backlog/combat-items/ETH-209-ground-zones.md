---
id: ETH-209
title: Ground zones - lasting effects on floor tiles that act on whoever stands in them
type: feature
status: idea
priority: P2
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-037, ETH-199]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
An ability can leave a zone on the floor: an area of tiles that lasts some turns and applies an effect or status to allies or foes standing in it each turn. The first users are the Warlord's *Banner of the Guild* (ETH-200) and the Mistcaller's Wellspring capstone, a healing spring (ETH-204). Burning ground for the Pyre tree can follow.

## Why
Nate (2026-12-04): push back goes into the ability engine (ETH-037), and zones become their own item next to the Mistcaller trees. Two capstones need them, and they are a new kind of run state (they live on the floor, not on an actor).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the zone shape (radius around a tile), duration, who it affects (allies, foes or both), and stacking when zones overlap
- [ ] Zones are run state on a floor: saved, invariants registered, a `STATE_VERSION` bump. They tick with the floor's turns and expire.
- [ ] An ability effect creates a zone (ETH-037 effect kinds); each turn, everyone in it gets its effect or status (ETH-199 statuses)
- [ ] The map draws zones without hiding glyphs, with a pattern or outline so color isn't the only sign; hover inspect names the zone and its turns left (`CLAUDE.md` §8)
- [ ] The AI knows about zones: allies step into a helpful zone when hurt and nearby, and out of a harmful one. The trace says why.
- [ ] Codex, tooltip and log text. Sim tests with a fixed seed and a hand-built map. T0 identity check (nothing creates zones yet), so 0 hash diffs apart from the version bump.

## Notes
- Owner: Claude by default. If Nate gives the Mistcaller (ETH-198 and ETH-204) to Gemini as its fourth item, this may go with it.
- Monster AI avoiding harmful zones can wait for a monster that uses them.

## Log
- 2026-12-04: Created from Nate's answer on the M4 class design page (question 7).
