---
id: ETH-041
title: Named uniques and bosses
type: feature
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-040, ETH-065, ETH-117, ETH-228, ETH-229, ETH-235, ETH-236, ETH-237]
created: 2026-11-17
updated: 2026-12-08
---

## Summary
Hand-written unique monsters with names, abilities and Codex entries.

## Why
Memorable foes for the Slay contract and mini-bosses. See `CLAUDE.md` §6.

## Acceptance criteria
- [ ] Unique defs with abilities built from effects
- [ ] A unique appears at most once per run
- [ ] Each Old Delve stratum has a themed mini-boss: a unique placed by the stratum's mini-boss hook (ETH-229) on its last floor, guarding the stairs down
- [ ] Codex entry unlocks on first sighting; kills are recorded

## Notes
- None yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-18: Ethan, an extremely rare and very weak boss, is filed as ETH-109.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 3. Uniques double as the themed mini-boss of each stratum (Nate: a mini-boss on the last floor of each 3-4 floor theme). Abilities come from ETH-228. Depends on ETH-228 and ETH-229.
- 2026-12-08: Nate approved the three mini-boss shapes on the M5 design page (Gran Hollowmoss, Foreman Dunmarrow, the Vigil-Keeper). Now depends on the three stratum items (ETH-235/236/237), since each boss leads monsters they add. Moved to wave 5.
