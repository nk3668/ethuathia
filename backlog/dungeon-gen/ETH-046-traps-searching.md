---
id: ETH-046
title: Traps and searching
type: feature
status: in-progress
priority: P3
milestone: M6
epic: dungeon-gen
size: M
depends_on: [ETH-057, ETH-058, ETH-060]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
Hidden traps on floors, a search action, and trap knowledge from the Cartographer.

## Why
More dungeon risk the player can plan around. See `CLAUDE.md` §4 (Cartographer).

## Acceptance criteria
- [ ] Five traps in content (effect, detection difficulty, Danger), placed by floor generation from floor 2 within the placement rules, each working once
- [ ] An unfound trap never reaches a decision, event, snapshot or log line
- [ ] Members notice traps by Wits; the party searches once after a trap is found or sprung and once before a guarded cache, and resting counts as searching
- [ ] Found traps are remembered, shown on the map and walked round; one that blocks the only way is disarmed by the best Finesse, and a failure springs it
- [ ] Monsters walk over traps safely and spring them only when shoved or pulled
- [ ] Tripwire Ledger (3 ranks) marks 20% of a floor’s traps per rank on arrival
- [ ] With traps switched off, runs match the base; saves from before load through a migration
- [ ] Log, Codex and tooltip text for each trap, and a trap is named as a cause of death

## Spec (approved by Nate, 2026-12-25)

**Outline**
- **Adds:** five hidden traps from floor 2 in both dungeons, noticing, searching, disarming, and one Cartographer node.
- **Player sees:** found traps on the map with a tooltip, log lines for found, sprung and disarmed traps, Codex entries, and a trap named as the cause of a death.
- **Main parts:** trap content and placement, springing, spotting and search, pathing and disarm, the Cartographer node.
- **Out of scope:** traps in bonus sections, trap Omens, spore beds (ETH-325, wave 5).

| Trap (working names) | Effect | From Danger |
|---|---|---|
| Dart slit | Damage: 10% of max HP, rising to 15% by Danger 12 | 2 |
| Snare | Rooted 3 turns | 2 |
| Clatter line | Wakes sleepers and draws monsters within 12 tiles | 2 |
| Firepot | Burning 3 turns | 4 |
| Numbing needle | Hobbled 6 turns | 5 |

**Rules**
- **Placement:** 1 to 3 a floor, each works once. Favors corridors and the approach to a guarded cache. Never near stairs or a gate, on a door, item or feature, or in a bonus section.
- **Noticing:** a member with a trap in view within 4 tiles notices it if their Trap spotting (Wits), less the trap's difficulty, beats a roll fixed for that member and trap. Walking past again doesn't reroll.
- **Searching:** one turn on the spot, +30 to that check and a reach of 6 tiles. Resting counts as searching.
- **When the AI searches:** with no threat about, once after a trap is found or sprung, and once before approaching a guarded cache. The best spotter within 4 tiles does it. Never twice for the same spot.
- **Found traps:** paths treat one like a fire vent, so any reasonable way round wins. Someone fleeing may still cross it.
- **Disarming:** if a trap blocks the only way, the member with the best Disarm (Finesse) on the floor goes to it and tries once. Failure springs it on them. If they can't get there within 20 turns, the blocked member tries.
- **Monsters** walk over traps safely. A shove or pull onto one springs it.
- **Cartographer:** *Tripwire Ledger*, 3 ranks for Chart Fragments, priced like Prospector's Eye. Each rank marks 20% of a floor's traps on arrival, found or not yet in sight.

**Code**
- New `src/content/traps.ts` (content kind) and `src/sim/traps/` (placement, springing, spotting, rules).
- **Hidden state:** traps sit in a new `Floor.traps` record, never in a snapshot. The feature entity is created only when a trap is found or sprung, following `src/sim/floors/gateSight.ts`.
- **Springing:** call it wherever `scorchOnVent` is called for movement (`coreActions.ts`, `pull.ts`, `pushBack.ts`). Effects go through `runEffect`; deaths use the existing `trap` killer kind.
- **Pathing:** `src/sim/goalMap.ts`, beside `VENT_PATH_COST` and `fleeingGrid`.
- **AI:** search and disarm rows indexed after `FOE_BASELINE` in `ai/engine.ts`, so no other rule's index moves.
- **Randomness:** every roll uses its own seeded stream per floor and trap, so no existing draw moves.
- **Switch:** `RunConfig.traps`, set by Prepare and the harness. Absent means none, so fixed-seed tests and runs saved mid-way don't change. The harness gets a flag to turn it off for T0.
- **Save:** `STATE_VERSION` 69, or 70 if #422 lands first.
- `src/content/town/cartographer.ts`, `src/meta/prepare/startPerks.ts`, map glyph (not `^`, and checked in the bundled font), logs, tooltips, Codex.

**Tests:** placement rules across seeds; each trap's effect; noticing, search and rest on hand-built maps; no repeat search; way round against only way; failed disarm; the 20-turn fallback; shoved monster; migration; Prepare always sets the switch. Guards (`ARCHITECTURE.md` §11.6): moving or swapping an unfound trap changes no decision, event, snapshot or log line until it is found or sprung.

**Risk:** this is the larger item. The disarm hand-off is the likeliest place for a stall, so it gets the closest review.

## Notes
- None yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-18: Trap spotting reads Wits and disarming reads Finesse (ETH-081).
- 2026-11-24: Moved from M4 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 2, beside ETH-027 (Nate approved the wave plan).
- 2026-12-25: Spec approved by Nate: setbacks rather than killers, searching at telling moments, disarm only what blocks the way, monsters only when shoved, and a ranked Cartographer node. Started in M6 wave 2, branch `eth-046` from `m6-wave-2`. Peer review: High (pathing, hidden state), once, on the wave PR to `main` (Nate).
