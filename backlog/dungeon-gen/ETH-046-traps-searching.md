---
id: ETH-046
title: Traps and searching
type: feature
status: done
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
- [x] Five traps in content (effect, detection difficulty, Danger), placed by floor generation from floor 2 within the placement rules, each working once
- [x] An unfound trap never reaches a decision, event, snapshot or log line
- [x] Members notice traps by Wits; the party searches once after a trap is found or sprung and once before a guarded cache, and resting counts as searching
- [x] Found traps are remembered, shown on the map and walked round; one that blocks the only way is disarmed by the best Finesse, and a failure springs it
- [x] Monsters walk over traps safely and spring them only when shoved or pulled
- [x] Tripwire Ledger (3 ranks) marks 20% of a floor’s traps per rank on arrival
- [x] With traps switched off, runs match the base; saves from before load through a migration
- [x] Log, Codex and tooltip text for each trap, and a trap is named as a cause of death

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
- 2026-12-25: Built on `eth-046` (61d6b0f2 to 7f38a504), with the wave branch merged in at 79740975. `STATE_VERSION` 70 (69 went to ETH-427).
- 2026-12-25: Nate decided during the build: a monster killed by a trap it was shoved or pulled into is a kill for whoever did it, with the trap named as the cause.
- 2026-12-25: Readings of the spec: the Ledger’s 20% a rank is a chance rolled for each trap, since a floor holds only 1 to 3; "blocks the only way" is judged by path cost (40 for a known trap), so a very long detour counts as blocked; a blocked member with a threat in sight or in bolt range tries the disarm at once; the bottom floor’s nothing-left retreat waits while a snare holds someone there, and every other retreat goes ahead.
- 2026-12-25: Two rounds of independent review. Fixed: waiting in harmful ground or under fire for a disarm, the snare rule delaying Fall back, a false "noise of the fight" line, missing tests, a member pulled onto a killing trap recorded as slain by a bolt, and shove kills missing from the run’s stats. The fixes for the last two and two text fixes had a self-review only.
- 2026-12-25: Checks on 7f38a504: typecheck and lint pass. The builder’s full run passed all 6,002 tests. The orchestrator’s run passed 6,001, with one 20 s timeout in `test/ui/runSummary.test.tsx` while a browser and dev server were also running; that file passes alone (27 of 27). T0 by the builder against e27cd78a (20 seeds, both dungeons, traps off, version matched) was identical.
- 2026-12-25: Browser check on the merged wave: Prepare for a new profile and with the Underfold open, a Gather run with a fallen bearer, traps marked, noticed, disarmed and sprung, tooltips, legend, Codex and the Ledger. No console errors.
- 2026-12-25: For the balance pass (20 seeds, party of 4): Old Delve 16 wins with traps and 15 without, 33 and 26 deaths, none by a trap; Underfold all wipes either way. Searching found 2 of 191 and 3 of 147 noticed traps. Stuck reports went from 11 to 4 in the Old Delve and from 3 to 14 in the Underfold; the builder replayed the 14 and found no trap rule or event in the 60 turns before any of them.
- 2026-12-25: Known and left: a monster shoved onto a killing trap by another monster dies with an unknown cause. Nobody gets the kill either way.
- 2026-12-26: Codex review of #425 (d78707f0), P2: the damage line named a trap sprung out of sight. Fixed in 5e4e7c47: that blow's damage, shield and status lines stay out of the log; a death still names the trap (Nate). Left as they are: a sighted sleeper "wakes at the clatter of a trap" even when the trap is unseen, and later ticks of a status name the status, not the trap.
- 2026-12-26: Nate waived the independent recheck of the review fixes (b05fe5e6, 5e4e7c47) and told Claude to merge #425. Codex reviewed d78707f0; the fixes after it were checked by the builder and the orchestrator only.
