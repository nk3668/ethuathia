---
id: ETH-027
title: Gather and Delve contracts
type: feature
status: done
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-114]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
Gather: collect N magical items of a set type spread across the floors. Delve: reach depth N and get back out.

## Why
More contract variety, each rewarding a different playstyle. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [x] Each dungeon offers one Gather and one Delve contract; the Underfold pair is hidden until the Underfold is open, and every named floor exists in its shallowest roll (content check)
- [x] With a Gather contract taken, exactly one item lies on a reachable tile of each floor in its range; without it, none
- [x] Progress counts goods carried by living members, falls when a bearer dies, and shows as "2/4" with a tooltip in the contract status and on party cards
- [x] The party fetches goods it has seen, never drops them for weight, and Delve and Reckless do not skip a floor in the range before its item is found; the floor turn limit still ends it
- [x] A Gather contract that can no longer be met says so in the log and the status, and the run goes on
- [x] Delve completes on reaching the target floor, and the party then walks out
- [x] Codex, tooltip and log text; where an unseen item lies never changes a decision

## Spec (approved by Nate, 2026-12-25)

**Outline**
- **Adds:** four repeatable contracts, one Gather and one Delve per dungeon.
- **Player sees:** the goal and floor range on Prepare, progress such as "2/4", goods on the map, a log line for each one found.
- **Main parts:** a `gather` objective, goods placement, small AI additions, UI text. Delve reuses the `reach` objective.
- **Out of scope:** final payouts (ETH-141), how strongly the party chases targets (ETH-031).

| Contract (working names) | Dungeon | Goal | Pays (until ETH-141) |
|---|---|---|---|
| The Lamp Count | Old Delve | Bring out 4 of the 6 wardlamps on floors 2 to 7 | 120 Renown |
| The Deep Sounding | Old Delve | Reach floor 8 and walk out | 120 Renown |
| The Lost Waystones | Underfold | Bring out 6 of the 9 waystones on floors 3 to 11 | 450 Renown |
| The Long Sounding | Underfold | Reach floor 18 and walk out | 700 Renown |

**Rules**
- **Floors:** every named floor exists in the shallowest roll (9 and 21), so nothing hints at dungeon or stratum length. A content check enforces it. The Underfold pair stays hidden until the Underfold is open.
- **Goods:** `relic` category, weight 1: never sold, used, salvaged or dropped for weight. Placed on a reachable tile in the far half of the floor.
- **Progress** counts goods carried by living members. A fallen bearer's goods lower it until someone picks them up.
- **AI:**
  - Fetches a seen item at any distance, as it does the relic.
  - Delve and Reckless don't skip a floor in the range until its item is found.
  - The floor turn limit still applies, and spares cover a missed floor.
  - Once every contract is done, the party heads home.
- **Too few left:** if the goods carried plus those still ahead can't reach the goal, the log and status say the contract can't be completed this run. The run goes on.

**Worth knowing:** like the slay contracts, these are shorter victories than the relic, and any victory opens the Underfold.

**Code**
- `src/content/objectives.ts`, `src/sim/quests/objectives.ts`: `gather { item, count, from, to }`, measured from state.
- `src/content/contracts.ts`: widen the floor check beyond building quests. New `src/content/gatherContracts.ts` for the goods and contracts.
- `src/sim/quests/`: a `quests.gather` plan hook on its own RNG stream, reusing `relicTile` with a distance parameter. `wantedItems` in `rules.ts` covers the goods.
- `src/sim/ai/stanceRules.ts` (`shareMet`): hold the floor, beside `foeHoldsFloor`.
- Contract status, party cards, map tooltip, log and Codex text.
- No `STATE_VERSION` bump. One item per floor is public, so "this floor's item is still lying here" tells the AI nothing the party doesn't know. Its position must never matter.

**Tests:** one item per floor in range across seeds, none without the contract; progress up, down and up again; no drop when overloaded; Delve and Reckless hold, then move on at the turn limit; "can't be completed"; moving an unseen item changes no decision; reach completes and the party walks out.

## Notes
- Delve already has its objective: `reach` (`src/content/objectives.ts`), used by The Long Muster. Gather needs a new objective kind and placement.
- Quest floors must fit every dungeon the contract is offered in.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 2, beside ETH-046 (Nate approved the wave plan).
- 2026-12-25: Spec approved by Nate: special goods, one a floor, with spares; the Old Delve pair is open from the start. Started in M6 wave 2, branch `eth-027` from `m6-wave-2`. Peer review: High (AI, item placement), once, on the wave PR to `main` (Nate).
- 2026-12-25: Built on `eth-027` (34467534 to e4bc7115). No `STATE_VERSION` bump of its own: the new saved fields are optional, and ETH-046 raises the version in the same wave.
- 2026-12-25: Nate decided during the build: when the party is heading home because its contracts were done, survivors fetch goods they have seen on their floor once no threat is near, never on another kind of retreat; and, for now, only while no living member has already left the floor (`someoneWentAhead`, to revisit with ETH-269).
- 2026-12-25: Settled while building: goods drop where a bearer dies (the relic and building-quest items don’t yet, ETH-431); the party card marker is only on members carrying goods; Delve and Reckless stop holding a floor once the goal can’t be met; a member gives up fetching after threats break it off twice on one visit.
- 2026-12-25: Two rounds of independent review. Fixed: a false "can’t be completed" while the party was split across the stairs; a member pacing for about 1,000 turns near a foe that holds its ground; early retreats logging that too few goods were left. The last round of fixes had a self-review only (Claude read the diff), so the wave PR’s peer review should look at `src/sim/quests/fetchRules.ts`.
- 2026-12-25: Checks on e4bc7115: typecheck, lint and all 5,901 tests pass, run by the builder and again by the orchestrator. The builder’s T0 against 0fc67f29 (20 seeds, both dungeons, contracts not taken) was identical. No browser check yet; it is done on the merged wave.
- 2026-12-25: For the balance pass: smoke wins of 20 with a default profile and a party of 4 were Lamp Count 20, Deep Sounding 20, Lost Waystones 6 and Long Sounding 0. In Lost Waystones, 9 of 25 goods dropped on the way home were picked up.
- 2026-12-26: Codex review of #425 (d78707f0), P2: goods already spotted kept the party past the floor limit. Fixed in b05fe5e6: at the turn cap or the Short Leash limit the search ends, goods underfoot included. The relic, building-quest items and the fetch on the way home are unchanged. 6018 tests pass; T0 identical in both dungeons.
- 2026-12-26: Nate waived the independent recheck of the review fixes (b05fe5e6, 5e4e7c47) and told Claude to merge #425. Codex reviewed d78707f0; the fixes after it were checked by the builder and the orchestrator only.
