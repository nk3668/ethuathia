---
id: ETH-354
title: Stop the Underfold contract reward revealing the hidden depth, and correct the Renown text
type: bug
status: done
priority: P1
milestone: M5.6
epic: quests
size: M
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
The relic contract's new depth bonus tells the player how deep the dungeon is on turn 1. The Prepare screen, the Codex and the Renown tooltip still describe the old amounts.

## Why
- `contractReward` (`src/sim/quests/contracts.ts:100`) adds `(dungeonDepth - 12) * 140` Renown. `announceContracts` emits it on the first turn and `questsSnapshot` (`src/sim/quests/index.ts:137`) exposes it all run. A reward of 1,500 with no Guild bonus means exactly 22 floors, although `depthRevealed` keeps that hidden until the bottom is reached or the depth is revealed.
- `src/ui/prepare/components/ContractsPanel.tsx:62` and `src/ui/codex/renderers/contract.tsx` show only the 100 Renown base. The Underfold pays 1,360 to 1,920.
- `RENOWN_FORMULA_TEXT` (`src/ui/shell/runSummaryText.ts:185`) gives only `10 x floor^1.3`. `renownForFloor` now adds `17 x (floor - 12)^1.55` past floor 12, so the per-floor list contradicts its own tooltip.

## Acceptance criteria
- [x] Before the depth is revealed, no event, snapshot, log line or tooltip carries a value the depth can be worked out from. Show the base plus "a bonus for depth", then the exact amount once revealed or paid.
- [x] The tracker still pays the full bonus, once, with the Guild and Omen multipliers applied as today.
- [x] Prepare and the Codex say that the bonus exists and how it grows.
- [x] The Renown tooltip explains the deep-floor bonus from the constants, with a deep example floor.
- [x] A hidden-state guard test covers the contract reward.

## Notes
`track.contracts` stores the reward from `contractsTaken`, so the payout has to be worked out at completion if the event stops carrying it. ETH-141 (scaling contract rewards by depth) overlaps; settle them together.

## Spec (approved by Nate, 2026-12-21)
Before the depth is revealed the player sees the base and the rule: "100 Renown, plus 140 for each floor the dungeon has past 12". The dungeon's floor range is already public on Prepare.

- **Known reward vs. paid reward:** split `contractReward` into the amount paid at completion (unchanged) and the amount known now. While `depthRevealed(state)` is false, `contractsTaken` and `questsSnapshot` carry the base reward and an optional plain-data marker for the rule (Renown per floor, and the floor it starts past). Once the depth is revealed they carry the exact amount and no marker.
- **When the marker applies:** only for a bottom-floor `recover` contract in a dungeon whose public depth range goes past floor 12. The Old Delve shows no bonus text.
- **Guild bonus:** the shown base and per-floor amounts both include it, so they agree with the payout.
- **Payout:** `contractCompleted` still carries the full reward, and `track.contracts` takes it from there. The Guild and Omen multipliers apply as today, once.
- **Run summary:** an unfinished contract on a run that never revealed the depth shows the base and the rule as unpaid. The run history format does not change.
- **Text:** Prepare (for the chosen dungeon), the Codex contract entry, the contract chip's tooltip and the log state the rule through one shared helper, built from the constants. `RENOWN_FORMULA_TEXT` explains the deep-floor bonus from its constants, and the examples add floor 20.
- **Guard test:** two runs that differ only in rolled depth give identical `contractsTaken` events, quests snapshots, log text and tracker extras until the depth is revealed.
- **Saves:** no version bump. A run saved mid-way by an older build may still hold the old exact figure in its tracker until it ends.
- **Hashes:** Old Delve T0 has 0 diffs. Underfold hashes may differ only through the reward stored in `track.contracts`.
- **ETH-141:** this settles its secrecy criterion for depth-scaled rewards. ETH-141 keeps the payout rebalance.
- **Peer review:** High (hidden state).

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: M5.6 Wave 1 (ETH-353 and ETH-354) started by Claude. Nate approved the spec above. Branch `eth-354-contract-depth-secrecy`, PR into `m56-wave-1`.
- 2026-12-21: PR [#310](https://github.com/nk3668/ethuathia/pull/310) opened into `m56-wave-1`. Self-review of `198d675` against the spec: no findings. `npm run check` passes (3,829 tests). Old Delve T0 against `deff76a`: 20 of 20 hashes match, solo and with a mixed party of four. Underfold, 8 seeds: hashes differ only through the stored reward; turns, outcomes and currency match. Prepare and the Renown tooltip checked in the browser. Peer review: High. Deferred: 200-seed suites (on hold).
- 2026-12-21: Nate decided the Codex hides the depth rule until a dungeon deep enough for it is open (today, the Underfold). Done in `3919cd6`; this replaces the spec's Codex wording. Codex renderers' `fields` now also takes the profile. Self-review: no findings. Typecheck, lint and all 3,830 tests pass; checked in the browser. UI only, so no sims were rerun. Not changed: the Renown tooltip still shows the deep-floor formula and a floor 20 example to every profile.
- 2026-12-21: Done. Nate told Claude to merge PR #310 into `m56-wave-1` with no peer review posted (waiver). Claude's own review and gates stand in for it. Deferred: 200-seed suites (on hold).
