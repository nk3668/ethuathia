---
id: ETH-029
title: Bounty board on the Prepare screen; bounty rewards are at risk
type: feature
status: done
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-023, ETH-024, ETH-064, ETH-114]
created: 2026-11-17
updated: 2026-12-26
---

## Summary
The Prepare screen offers a few bounties (side quests, e.g. "kill 3 trolls", "drink from a fountain") to accept. Bounties never end the run, and their rewards join the run's at-risk total.

## Why
Side goals that shape what the party chases without replacing the main goal. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [x] Bounty definitions in `src/content/` (objective, reward, dungeon), validated at load time, with the first set from the spec
- [x] The board offers 3 bounties, stable across reloads and new after each finished run, and names nothing the player hasn’t met; the player takes up to `bountySlots` (1, or 2 with Second Posting)
- [x] Completing a bounty logs it and adds its reward once to the at-risk total, with the Omen multiplier; a wipe takes 25% of it like other earnings
- [x] Completing a bounty never ends the run, sends the party home or counts for victory
- [x] Route bounties (a side of a fork, or a named way) pay on reaching the floor where the sides meet again
- [x] The run status shows progress, and the run summary and history list bounties completed and failed
- [x] With no bounty taken a run is unchanged, and a version 70 save loads

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** side quests picked on Prepare.
- **Player sees:** a board of 3 bounties, take 1; progress in the run; results in the summary; a town node for a second bounty.
- **Out of scope:** how strongly the party chases bounties (ETH-031), bounties found in the dungeon (ETH-030), final payouts (ETH-141).

**Rules**
- The board shows 3 bounties for the chosen dungeon: at most one kill bounty and one route bounty.
- It changes after each finished run. It is worked out from the run number (`history.totals.runs`) and the dungeon, so reloading can't reroll it and no board needs saving.
- Taking none is allowed. A remembered pick counts only while it is on offer, so auto-restart runs without a bounty once the board changes. Rematch keeps the last run's bounties.
- A finished bounty pays once, into the at-risk total. The Omen multiplier applies; the Guild's contract bonus does not. It never ends the run or turns the party for home.
- A bounty never names something the player hasn't met: kill bounties need the monster in the Codex, route bounties need that way or stratum. One the chosen Omens rule out (fountains under Dry Wells 2) says so and can't be taken.
- A route bounty pays when the party reaches the floor where the two sides meet again, not on taking the stairs. A run whose forks don't roll the named way just fails it, at no cost, and the text says so.
- **No new AI.** One existing rule already applies: the party strikes a sleeping bounty target first. Chasing targets harder is ETH-031, next wave.
- Finished bounties count toward Mastery XP, as the code already intends.

**First set** (names and pay are placeholders until ETH-141)

| Kind | Old Delve | Underfold | Pays (Delve / Underfold) |
|---|---|---|---|
| Kill N of a common monster | 3 bounties | 3 bounties | 15 / 50 Trophies |
| Drink from 2 fountains | yes | yes | 25 / 80 Renown |
| Find 3 traps | yes | yes | 25 / 80 Renown |
| Reach a floor | floor 8 | floor 9 | 25 / 80 Renown |
| Cross a named side of a fork | both sides | all four sides | 40 / 120 Renown |
| Cross a named way (Blooded, Laden, Wakeful) | yes | yes | 40 / 120 Renown |

The builder sets each N from a 20-seed smoke run, so that it is neither automatic nor out of reach.

**Town node:** *Second Posting*, Guild Hall row 5, 900 Renown, new capacity `bountySlots`. Tier II's four lanes are full, so it takes a fifth.

**Code**
- `src/content/bounties.ts`: extend the stub def with `objective`, `reward` and `dungeon`, plus a content check that named floors exist in the shallowest roll (as `checkContractFloors`). Defs go in a new file.
- `src/meta/prepare/bounties.ts`: a `RunChoiceSection` and one line in `RUN_CHOICES`. No save version bump, because missing sections default.
- `src/sim/quests/bounties.ts`: reuse the objective engine (owner `bounty`), following `CONTRACTS_TRACKER`. Events for taken, progress and completed. A quiet event for crossing a branch, using `floorBelowFork`.
- UI: a panel beside `ContractsPanel`, lines in `RunStatusPill`, a section in `RunSummarySections`, `RunRecord.bounties` (optional) in the history, log and Codex text.
- `STATE_VERSION` 70 → 71 with a migration.

**Tests:** the board is stable per run number and changes after a run; hidden content is never offered; slots with and without the node; paid once, with the multiplier; 25% lost on a wipe; completing one doesn't turn the party back or count for victory; both route kinds; a version 70 save loads.

## Notes
- The board size and accept limit are later Guild Hall or Tavern upgrades.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 3, beside ETH-129 (Nate approved the wave plan).
- 2026-12-25: Nate approved bounties that name a route (from the M5.7 review deck).
- 2026-12-26: Spec approved by Nate: the board offers 3, the player takes 1, and a Guild Hall Tier II node adds 1. Started in M6 wave 3, branch `eth-029` from `m6-wave-3`. Peer review: High, once, on the wave PR to `main` (Nate).
- 2026-12-26: Decided by Nate during review: keep two different fountains, although it is rarely completed, and ask for floor 8 (Old Delve) and floor 9 (Underfold) instead of 6 and 12.
- 2026-12-26: Built and merged into `m6-wave-3` (#428). `STATE_VERSION` 71, history slice 11; both migrations change nothing. With no bounty taken, 20 seeds in both dungeons match the base exactly.
- 2026-12-26: Completed out of 20 runs, Old Delve, fresh and upgraded guild: rats 11 and 11, hounds 11 and 17, pickmen 11 and 16, fountains 0 and 2, traps 10 and 20, floor 8 14 and 20, the Galleries 12 and 19, the Chandlery 0 and 0. Underfold, upgraded guild: kills 13 to 14, fountains 7, traps 15, floor 9 8, the Ash Kilns 3. Noted on ETH-141.
- 2026-12-26: Independent agent review; findings fixed. The browser check and peer review happen on the wave.
- 2026-12-26: Browser check passed on the merged wave. Nate chose to merge the wave PR (#430) first and have Codex review it afterwards.
- 2026-12-26 — [#434](https://github.com/nk3668/ethuathia/pull/434) follows up on #430. Checked the Prepare layout against the panel and documented the board’s position, slot limits and Dry Wells II restriction. No UI code changed. Codex self-reviewed `9e2a998e` with no further findings. `npm run check` passed (6,121 tests). Nate waived independent review for #434 and authorized the merge on 2026-12-26.
