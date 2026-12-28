---
id: ETH-141
title: Fixed contract payouts, multi-contract bonuses and exploration Renown
type: chore
status: pending-review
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
- 2026-12-27: Self-reviewed [#445](https://github.com/nk3668/ethuathia/pull/445) at f26384e8 against 1196a715. Intervening main change #442 is backlog only. Verified price parity, legacy depth secrecy, Guild rounding, loss and recovery, victory-only bonus, history and migration coverage. No remaining implementation blockers. High peer review pending, particularly late income and the shared multiplier.
- 2026-12-27: The first gate exposed legacy hash expectations and an in-flight Prepare text change. Narrowed the migration to runs with quests and verified the old ledger price marker. The final check passed typecheck, lint and all 6,515 tests across 480 files. Content validation passed. Edge at 1080 × 768 showed 165 / 990 relic Renown and 29 / 176 extra Renown for relic + Gather with 10% Guild, without horizontal overflow or console errors.
- 2026-12-27: Old Delve T0 against 1196a715, contracts off, 300 steps or settlement, 20/20 state hashes identical with only the version normalized. Paired seeds 1–20 per dungeon used progressed Vanguard, Lorekeeper, Reaver and Outrider with random:25 talents, Contract Board, Contract Bounty rank 3, relic and Gather, prompts off. All settled. Baseline and revised Underfold step budgets were 25,000 and 30,000. Every run finished in fewer than 24,000 steps. Extended runs remain deferred.
- 2026-12-27: Old Delve victories 20 → 20, Renown/hour 4,510 → 5,121, Trophies/hour 15,745 → 15,701. Underfold victories 8 → 7, Renown/hour 10,347 → 4,127, Trophies/hour 15,270 → 15,353. At 1× the 64,050 Renown Tier III total takes about 26.1 Underfold runs (15.5 hours) instead of 9.3 (6.2 hours) at these sample rates. Flag for Nate. No Town prices changed.
