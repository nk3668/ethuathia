---
id: ETH-030
title: Bounty encounters inside the dungeon
type: feature
status: done
priority: P3
milestone: M6
epic: quests
size: M
depends_on: [ETH-029, ETH-114, ETH-116]
created: 2026-11-17
updated: 2026-12-26
---

## Summary
Some bounties are found during the run, such as a captive asking for rescue or a strange shrine with a request.

## Why
Surprises mid-run without setup. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [x] Floor generation places the three encounters, seeded, within the spec's frequency and floor limits
- [x] Using one adds its bounty to the run with a log line; only events from then on count
- [x] About 3 in 4 found bounties are kills, for creatures of the stratum they are found in
- [x] A found bounty then works like a board bounty: chase rules, at-risk pay, Omen multiplier, status bar, summary and history
- [x] The party walks to a giver only within the ETH-031 limits (8 steps, or 30 with *Bounty hunter*)
- [x] Found bounties never reach the board, its config checks or a Rematch
- [x] What a giver holds never reaches a decision, event, snapshot or log line before it is used
- [x] With the switch off, runs match the base; saves from before load through a migration
- [x] Codex, tooltip and log text for each encounter and bounty

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** a caged captive, a strange shrine and a dead delver's letter; using one adds a bounty, usually a kill.
- **Player sees:** a new thing on the map, a log line, and the bounty in the status bar, summary and history.
- **Out of scope:** followers or escorts, prompts (ETH-226), final payouts (ETH-141), Rescue contracts (M7).

**Behavior**

| Encounter (working names) | Usual request | Other request |
|---|---|---|
| Caged captive | Kill 4–6 of the creatures that took them (always) | none |
| Strange shrine | Kill, about 60% | Drink from 1 more fountain, or find 2 hidden traps |
| Delver's last letter | Kill (avenge them), about 60% | Carry it 3 new floors deeper |

- **Kills are the main focus (Nate):** roughly 3 in 4 found bounties. Each stratum an encounter can appear in has two kill bounties, for creatures common there.
- **How often:** the Old Delve has a 50% chance of one, on floors 2–7. The Underfold has two separate 50% chances, on floors 2–8 and 9–16. Never on a stratum's last floor, so there is still somewhere to hunt.
- **Taking it:** automatic on use, because it costs nothing and failing costs nothing. It uses no bounty slot. Only events from then on count.
- **Who goes to it:** the baseline walks up to 8 steps when calm and *Bounty hunter* up to 30, under every existing limit in `bountyLimits.ts`.
- **Afterwards** it is an ordinary bounty: same chase rules, at-risk pay and Omen multiplier. It never ends a run or counts for victory. A Rematch doesn't copy it.
- **Pay (placeholder until ETH-141), below the board's because the requests are smaller:** kills 10 Trophies (Underfold 35), others 15 Renown (Underfold 50).
- **Ruled out:** no fountain request under Dry Wells 2, and no trap request with traps off.
- **Names:** a giver may name a creature the player hasn't met. The board's rule against that stays; the creature's Codex entry still opens only on sight.

**Implementation**
- `src/content/bounties.ts`: optional `found { encounter, strata? }` on `BountyDef`. Defs go in a new `foundBounties.ts`, encounters and features in `bountyGivers.ts`. The letter counts first-visit `floorEntered` events, so no new objective kind is needed.
- `src/content/encounters.ts`, `src/sim/floors/encounterOutcomes.ts`: new outcome kind `bounty`. The chosen bounty sits in the part's secret `data` until used.
- New `src/sim/quests/bountyGivers.ts`: a floor plan hook with its own seeded streams. Reuse `freeTiles` from `encounterPlacement.ts` (export it) and `floorSpan`.
- `src/sim/quests/bounties.ts`: event `bountyFound`, then `trackObjective`. Four places assume every bounty comes from the config:
  - the `quests.bounties` invariant compares against the config, so mark found ones
  - `BOUNTIES_TRACKER` keeps no state without config bounties, so start it on `bountyFound`
  - `announceBounties` must not announce a found one as "taken"
  - events earlier in the same step must not count
- `src/sim/quests/bountyRules.ts`: a new aim in `cond.bounty_target` / `act.seek_bounty` for a remembered, unused giver. No new rule row, so rule indexes don't move.
- `src/meta/prepare/bounties.ts`: found defs never reach the board, config checks or Rematch.
- Switch `RunConfig.bountyEncounters`, set by Prepare, with harness flag `--no-bounty-encounters`. Log, Codex, tooltip and map glyphs.

**Tests:** frequency and floor limits over many seeds (generation only); each request taken, progressed and paid; no counting of earlier events; 8 and 30 steps just inside and outside; each limit holds; a run with and without a board bounty; wipe and Omen pay; save and load around taking one; board and Rematch exclude found defs. **Hidden-state guard:** swapping the held bounty changes no decision, event, snapshot or log line before use.

## Notes
- None yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine), ETH-116 (dungeon encounters) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M4 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 5, beside ETH-325 (Nate approved the wave plan).
- 2026-12-26: Nate approved the spec. All three encounters, with kill bounties as the main focus (read as: all three mostly ask for kills); about half of runs have one, up to two in the Underfold, on top of the board's.
- 2026-12-26: Peer review raised from Medium to High: it adds an AI errand, rewards and hidden state. Once, on the wave PR.
- 2026-12-26: Started in M6 wave 5 on branch `eth-030`, worktree `.claude/worktrees/eth-030`, into `m6-wave-5`.
- 2026-12-26: Built (c2954188 to fb3ac24d): Captive's cage, Leaning shrine and Last letter. Readings of the spec: a run never repeats a giver or a found bounty; the letter asks to be carried only where 3 more floors fit the dungeon's shallowest roll, so it doesn't give away the depth; a found bounty's Codex entry shows once it is taken.
- 2026-12-26: Spec corrected during the build: no kill bounties for the Hollow Court, because the last floor window ends above it. 30 found bounties in all.
- 2026-12-26: Agent review of fb3ac24d: the Upper Workings' Gloam rat bounty could rarely be finished, and some limits had no test. Fixed in fc3d4183 and 938caeda. Spore puffs replaced the rats after comparing 8 creatures over 20 seeds: 17 of 20 parties finish it from floor 2 without *Bounty hunter* (Moss tender 6, Ashmite swarm 13). A new test checks each kill bounty's supply. My own read of the diff found nothing more.
- 2026-12-26: Checks on 938caeda, with ETH-325 merged in: typecheck, lint and 6355 tests pass. T0 with both features off (20 seeds, version matched) is identical in both dungeons.
- 2026-12-26: For the balance pass (20 solo seeds, givers and beds on against both off): wins unchanged (2 and 0); Old Delve mean depth 8.6 both ways, stuck runs 3 to 4; Underfold 4.2 to 4.0, stuck runs 2 both ways. 11 of 13 givers were seen, all 11 were used, 5 bounties were finished. The added stuck run (Old Delve seed 1) is a flee from a faster swarm and happens without the bounty too. Slate hounds asked for on floor 7 are thin (enough in 4 of 7 seeds).
- 2026-12-26: Done, PR #436 into `m6-wave-5`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Browser check on the merged wave (c4f12b4a), on a fresh profile: 9 of 20 Old Delve runs took a bounty, from all three encounters, and each encounter had at least one finished. Map glyph, tooltip, log, status bar, summary, last run and Codex are right, a bounty not taken yet stays out of the Codex, and the console has no errors. `npm run check` passes (6355 tests).
- 2026-12-26: Codex review of the wave PR #437 (8ac6402e) requested changes. Fixed in 66771706: a found bounty shows in the Codex as soon as it is taken, not only once the run is banked; `createRun` refuses a found bounty in `RunConfig.bounties`. Each fix has a test that fails without it.
- 2026-12-26: Nate waived the re-review of the fixes to PR #437 and gave the go-ahead to merge it into `main`.
