---
id: ETH-305
title: Add the Elder Grove and its keepers
type: content
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-383]
created: 2026-12-14
updated: 2026-12-23
---

## Summary
Add the Elder Grove and its keepers.

## Why
Give injured parties a reason to risk a dangerous approach to friendly healers.

## Acceptance criteria
- [x] Place hostile creatures on the approach and the keepers in a sheltered clearing. Ensure idle parties can reach and leave it.
- [x] The keepers are **not creatures** for now (Nate, 2026-12-14): scenery around an ETH-116 encounter that can't be targeted, hit or attacked. ETH-310 (M6) makes them creatures.
- [x] Once per grove, offer healing to surviving party members, supplies such as potions and food, and guaranteed currency. Keep loot below vault quality.
- [x] Test injured and healthy parties, full packs, return visits and no duplicate grants. Explain the keepers' offer and outcome in the log, and add Codex entries for the grove and its chart.
- [x] Its own themed gate (ETH-303): a curtain of living roots and thorn that parts for the chart holder.
- [x] The offer heals every living member on the floor to full and places two healing potions and two foods, using ETH-116's party-wide effects and item outcomes. Nothing spawns or paths into the clearing.
- [x] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Spec (approved by Nate, 2026-12-22)
- **Type:** `section.elder_grove`, 38x24 beside the smallest floor to 52x32 beside the largest, with `heals: true`. The Rootpaths chart already names it.
- **Layout:** a tree-lined ring around a walled clearing, whose single opening is on the side away from the entrance. Three or four predators from the floor's own pool, multiplied by `draft.scale`, hunt the ring.
- **Shelter (Nate: full shelter):** a new `curtain` feature kind on the opening. Party members walk through it, straight on only, as with a doorway. It always blocks sight both ways. Monsters can't step onto it or path through it, and no spawn, surge, respawn, blink or push puts one inside. An invariant checks that.
- **Keepers:** scenery around one encounter, used once from an adjacent tile. It heals every living member on the floor to full, leaves two mending draughts and two foods on the ground, and pays 5 Fragments.
- **Tests:** injured and healthy parties; Cautious on both sides of 70%; full packs; return visits and no second grant; a monster chasing a member to the curtain; surge and respawn after the gate opens; every way a monster can move or appear; reload inside.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. The spec above settles the details.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; keepers are not creatures until ETH-310 (M6).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 14. Also depends on ETH-376, split from ETH-303.
- 2026-12-22: Wave 14 spec approved by Nate. To be built on `eth-305-elder-grove`, from `m56-wave-14`, once ETH-383 is merged there. Sonnet builder, Opus review. Peer review: High. Nate allowed merging this wave's item PRs into `m56-wave-14` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#359](https://github.com/nk3668/ethuathia/pull/359), with ETH-304 merged in. 4,473 tests pass. T0 with sections off, 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`, matches the wave branch in every state hash.
- 2026-12-22: A fresh-context Claude review reproduced two defects, both fixed: casters could hit someone on the curtain who couldn't see them, and Reckless always left the keepers' items behind. The orchestrating session checked the fixes; there was no second review round.
- 2026-12-22: Claude's reading of the stance rule, for Nate to confirm: picking up what the reward left on the ground is part of claiming it, so Cautious and Reckless collect it and then leave.
- 2026-12-22: Trees are plain rock, with no terrain of their own. The food outcome is `find` (one item category at the floor's depth); `loot` is the vault's. For ETH-310: the keepers are the feature `feature.grove_keepers` with `encounter.grove_keepers`.
- 2026-12-23: Nate confirmed that Cautious and Reckless collect what the keepers leave, then go.
