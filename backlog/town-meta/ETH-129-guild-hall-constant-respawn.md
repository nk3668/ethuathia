---
id: ETH-129
title: Constant floor respawns on revisit, as an Omen
type: feature
status: idea
priority: P2
milestone: M6
epic: town-meta
size: S
depends_on: [ETH-025, ETH-063, ETH-185]
created: 2026-11-22
updated: 2026-12-25
---

## Summary
An Omen that refills every floor the party comes back to, for more fights, XP and Trophies at higher risk. A town node unlocks it, the player switches it on at Prepare, and the Omen reward multiplier pays for it.

## Why
Requested alongside ETH-025 so players who want constant floor respawns beyond the one-time return-trip repopulation can unlock it in town and opt into it.

## Acceptance criteria
- [ ] An Omen def with ranks (`src/content/townOmens.ts`) sets `FLAG_CONSTANT_RESPAWN` and pays through the one reward multiplier; a town node unlocks it
- [ ] With the Omen on, revisiting any vacated floor after its cooldown repopulates it with monsters
- [ ] The return-trip surge still happens with the Omen on, so it never makes the way home easier
- [ ] Codex and Town tooltips explain the risk/reward and cooldown clearly
- [ ] Tests cover `buildRunConfig` applying the flag and repeated repopulation in a run

## Notes
- ETH-025 already wired `FLAG_CONSTANT_RESPAWN` (`'floors.constant_respawn'`) and `CONSTANT_RESPAWN_COOLDOWN` in `src/sim/floors/respawn.ts`, so this needs no new sim state.
- `maybeRespawnFloor` skips the return-trip surge while the flag is on (`surged = !continuous && …`). As a paid Omen that could make the climb home easier, so it has to change.

## Log
- 2026-11-22: Created during ETH-025 planning from Nate's feedback.
- 2026-11-24: Town trees v4 (Nate): no tree node turns on dungeon systems directly, and extra risk pays through Omens. Moved to M6 to become an Omen (unlocked by a node, switched on at Prepare, paid through the Omen multiplier, ETH-185) instead of a plain Guild Hall upgrade. Rewrite the criteria when it is picked up.
- 2026-12-25: Rewritten as an Omen, as decided on 2026-11-24, and retitled.
- 2026-12-25: M6 wave 3, beside ETH-029 (Nate approved the wave plan).
