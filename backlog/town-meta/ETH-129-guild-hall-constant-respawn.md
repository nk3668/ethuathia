---
id: ETH-129
title: Unquiet Halls - an Omen that keeps floors from staying cleared
type: feature
status: in-progress
priority: P2
milestone: M6
epic: town-meta
size: M
depends_on: [ETH-025, ETH-063, ETH-185]
created: 2026-11-22
updated: 2026-12-26
---

## Summary
An Omen that sends new monsters to floors the party is on or comes back to, for more fights, XP and Trophies at higher risk. A town node unlocks it, the player switches it on at Prepare, and the Omen reward multiplier pays for it.

## Why
Requested alongside ETH-025 so players who want constant floor respawns beyond the one-time return-trip repopulation can unlock it in town and opt into it.

## Acceptance criteria
- [ ] Unquiet Halls has 3 ranks, pays through the one reward multiplier and is unlocked by a Library node
- [ ] While the party is on a floor, groups arrive out of sight on each rank’s schedule and never past its cap per visit; they pay normal XP and Trophies
- [ ] Coming back to a floor vacated for 50 turns or more refills it, early retreats included; a shorter absence continues the same visit
- [ ] With the contracts done, the first climb onto each floor still gets the return-trip surge, whatever arrived earlier
- [ ] The party still finishes and leaves a floor at rank 3
- [ ] Codex, tooltip, Town and log text; with the Omen off a run is unchanged

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** *Unquiet Halls* (working name), an Omen that keeps floors from staying cleared.
- **Player sees:** a new Omen with 3 ranks, a Library node, a log line when something arrives.
- **Why not revisits only:** the AI climbs only when heading home, and on a won run the return surge already fills each floor, so the Omen would have mattered only on early retreats (Nate chose the wider version).

| Rank | While the party is on a floor | Reward |
|---|---|---|
| 1 | 1 group, after 200 turns | +10% |
| 2 | Up to 2 groups, one every 150 turns | +20% |
| 3 | Up to 3 groups, one every 100 turns | +30% |

**Rules**
- A group is 1 monster on shallow floors and 2 to 3 deeper, from the floor's own monsters and Danger. It arrives out of sight, away from the party and the stairs.
- They pay normal XP and Trophies. They don't know where the party is, unlike Short Leash hunters.
- The cap per visit stops farming and guarantees the party can still finish a floor. Coming back within 50 turns continues the same visit.
- Coming back to a floor after 50 turns also refills it, early retreats included.
- **The surge stays:** with the contracts done, the first climb onto each floor always gets the normal return surge, whatever arrived earlier. That fixes today's skip in `maybeRespawnFloor`.
- Unlock: a Library node, row 5, 1,500 Renown (the price of Teeming Dark and Deep Surge).

**Code**
- `src/content/townOmens.ts` and `src/sim/stats/omenEffects.ts`: the def and rank table, using the usual rank flags. Remove the unused `FLAG_CONSTANT_RESPAWN`; keep `RespawnConfig.continuous` for tests.
- `src/sim/floors/respawn.ts`: surge fix and refills. New `src/sim/floors/unquiet.ts` for the timed groups.
- Share `arrivalTiles` and pack placement with `shortLeash.ts` instead of copying them. Own RNG stream per floor, visit and group.
- New state fields are optional. If a version bump is needed, it goes on top of ETH-029's.

**Tests:** each rank's timing and cap; nothing arrives in view or at the stairs; kills pay; quick hops don't reset the count; the surge happens once per floor with the Omen on; refills on a retreat; both Omens together; the party still leaves a floor at rank 3; save and load mid-visit; no change with the Omen off.

## Notes
- ETH-025 already wired `FLAG_CONSTANT_RESPAWN` (`'floors.constant_respawn'`) and `CONSTANT_RESPAWN_COOLDOWN` in `src/sim/floors/respawn.ts`, so this needs no new sim state.
- `maybeRespawnFloor` skips the return-trip surge while the flag is on (`surged = !continuous && …`). As a paid Omen that could make the climb home easier, so it has to change.

## Log
- 2026-11-22: Created during ETH-025 planning from Nate's feedback.
- 2026-11-24: Town trees v4 (Nate): no tree node turns on dungeon systems directly, and extra risk pays through Omens. Moved to M6 to become an Omen (unlocked by a node, switched on at Prepare, paid through the Omen multiplier, ETH-185) instead of a plain Guild Hall upgrade. Rewrite the criteria when it is picked up.
- 2026-12-25: Rewritten as an Omen, as decided on 2026-11-24, and retitled.
- 2026-12-25: M6 wave 3, beside ETH-029 (Nate approved the wave plan).
- 2026-12-26: Spec approved by Nate: the Omen also sends monsters while the party is on a floor, not only on revisits. Size S to M, retitled. Started in M6 wave 3, branch `eth-129` from `m6-wave-3`. Peer review: High, once, on the wave PR to `main` (Nate).
