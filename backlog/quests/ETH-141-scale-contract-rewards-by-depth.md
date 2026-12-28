---
id: ETH-141
title: Fixed contract payouts, multi-contract bonuses and exploration Renown
type: chore
status: done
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

- [x] Old Delve exploration unchanged. Underfold pays round(30 * floor^0.8) from floor 2 without the extra deep term. Preserve existing runs and history.
- [x] Relics pay 150 / 1,200 Renown plus 15 Fragments in the Underfold. Slay pays 175 / 200 / 800 for Nan, Captain and Brother. Gather and Delve pay 120 / 900. Gather goods weigh zero. Two fountains pay 50 / 200. Underfold trap and floor bounties pay 100, routes 150, and found non-kill bounties 75. Trophy payouts and building quest prices stay fixed.
- [x] Successful extraction with 2/3/4 completed contracts adds 10/20/30% of Guild-adjusted contract Renown and Trophies, rounded down per currency before run multipliers. Show separately on Prepare and in results and history.
- [x] Verify previews, secrecy, settlement, loss, saves, 20-seed comparisons and late Town affordability. Leave Town prices intact.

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
- 2026-12-27: Nate approved a target near 7,000 banked Underfold Renown/hour. Raised the exploration coefficient to 30 and revised Underfold contract and bounty prices per the criteria above. The Guild, extraction and Omen rules, Fragments, Trophy prices, Town costs and Old Delve payouts stay unchanged. Pre-ETH-141 saves retain the old Underfold quotes, including non-kill bounties discovered after loading.
- 2026-12-27: Repeated the 4118ec18 Underfold setup with the same seeds 1–20 and identical options. The party banked 83,050 Renown in 213,811 steps (11.878 hours at 1×), or 6,992 Renown/hour. Every seed matched its prior outcome, depth, contract count and steps. Seven victories, 13 wipes, 15,353 Trophies/hour. Guild Hall Tier III takes an estimated 15.4 runs (9.2 hours) with all Renown dedicated to it. No board bounties were selected. The sample includes found bounties and only the relic plus Gather loadout.
- 2026-12-27: Confirmed 135 focused tests and content validation. Edge at 1080 × 768 displayed 1.32k Renown plus 15 Fragments with the 10% Guild upgrade and 231 extra Renown for both contracts. The full check passed 6,516/6,517 tests. Corrected the last test's obsolete 50-Renown expectation for found bounties. Typecheck, lint and all 45 tests across four affected suites then passed. High peer review still required on [#445](https://github.com/nk3668/ethuathia/pull/445).
- 2026-12-27: Nate retargeted [#445](https://github.com/nk3668/ethuathia/pull/445) to `m6-wave-8` and authorized the item merge. Self-review of 2908022a against 514c98b7 confirmed ETH-141 alone, matching prices, legacy rates and Guild rounding. No unresolved threads or hosted checks. High independent review is deferred to the combined wave PR before main per the Wave 8 handoff in ETH-105. Both items assigned run v77 and history v12. Integrate #446 with distinct migrations for each change and verify multiplier ordering. ETH-225 remains on hold.
- 2026-12-27: Final merge gate for #445 passed typecheck, lint and all 6,517 tests across 480 files on the Wave 8 item checkout.
- 2026-12-28: Independent peer review by Gemini/Antigravity on Wave 8 PR #447 (2925514a) flagged RenownSourceBar omitting contractBonus plus 3 minor notes (reportFromRecord renownPerFloor guard, empty contractBonus guard, test formatting). Addressed all 4 items on m6-wave-8; Nate waived re-review of the fixes and authorized merging #447 to main.
