---
id: ETH-354
title: Stop the Underfold contract reward revealing the hidden depth, and correct the Renown text
type: bug
status: idea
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
- [ ] Before the depth is revealed, no event, snapshot, log line or tooltip carries a value the depth can be worked out from. Show the base plus "a bonus for depth", then the exact amount once revealed or paid.
- [ ] The tracker still pays the full bonus, once, with the Guild and Omen multipliers applied as today.
- [ ] Prepare and the Codex say that the bonus exists and how it grows.
- [ ] The Renown tooltip explains the deep-floor bonus from the constants, with a deep example floor.
- [ ] A hidden-state guard test covers the contract reward.

## Notes
`track.contracts` stores the reward from `contractsTaken`, so the payout has to be worked out at completion if the event stops carrying it. ETH-141 (scaling contract rewards by depth) overlaps; settle them together.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
