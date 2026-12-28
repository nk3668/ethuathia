---
id: ETH-141
title: Fixed contract payouts, multi-contract bonuses and exploration Renown
type: chore
status: in-progress
assignee: codex
priority: P3
milestone: M6
epic: quests
size: S
depends_on: [ETH-024, ETH-026, ETH-027, ETH-029, ETH-085, ETH-132, ETH-133]
created: 2026-11-23
updated: 2026-12-27
---

## Approved scope

Quote contracts at Prepare with Guild bonuses. Preserve separate Omen and wipe accounting. Remove hidden depth from new contract prices.

## Acceptance criteria

- [ ] Old Delve exploration unchanged. Underfold pays round(15 * floor^0.8) from floor 2 without the extra deep term. Preserve existing runs and history.
- [ ] Relics pay 150 / 900 Renown plus 15 Fragments in the Underfold. Slay pays 175 / 200 / 600 for Nan, Captain and Brother. Gather pays 120 / 700 and its items weigh zero. Two fountains pay 50 / 150. Other prices stay fixed.
- [ ] Successful extraction with 2/3/4 completed contracts adds 10/20/30% of Guild-adjusted contract Renown and Trophies, rounded down per currency before run multipliers. Show separately on Prepare and in results and history.
- [ ] Verify previews, secrecy, settlement, loss, saves, 20-seed comparisons and late Town affordability. Leave Town prices intact.

## Log
- 2026-11-23: Created per M1.5 planning decision to defer depth-scaled contract reward balancing until the end of M2.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-21: ETH-166 added depth scaling to the Underfold relic contract, and ETH-354 keeps it from revealing the hidden depth. The payout rebalance stays here.
- 2026-12-25: M6 wave 8, beside ETH-105 (Nate approved the wave plan).
- 2026-12-25: Payouts are reasoned starting values, with no tuning sweep: the balance pass (ETH-167) moved to `later`. Settle the Renown changes proposed on the `eth-427-early-difficulty` branch before this starts.
- 2026-12-27: Nate approved this replacement scope for M6 Wave 8. Codex owns ETH-141 in .claude/worktrees/eth-141 on eth-141 from main, targeting main. ETH-105 remains separate and ETH-225 stays on hold. High peer review for rewards and saves.
- 2026-12-27: Nate assigned ETH-105 to Gemini. Integration should retain both save migrations and apply run-wide multipliers after the contract bonus. ETH-141 uses run v77 and history v12.
