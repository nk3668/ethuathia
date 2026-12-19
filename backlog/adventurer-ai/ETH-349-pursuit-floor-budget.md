---
id: ETH-349
title: Stop Charge and Finisher from overriding the floor exit indefinitely
type: bug
status: done
priority: P1
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: [ETH-322]
assignee: codex
created: 2026-12-18
updated: 2026-12-18
---

## Summary
Two [ETH-166](../tools-balance/ETH-166-foes-and-loot-balance-pass.md) Old Delve runs still chase a wounded enemy after 12,000 steps. A moving hero avoids stationary stuck detection and personal tactics run before the baseline floor exit.

## Spec
When the existing floor safety rule can lead the hero to reachable stairs, let Charge and Finisher yield to it. Preserve normal pursuit, the grace period for a hurt party member, adjacent combat and Fall back. Keep the existing rule order, trace, save format and floor budgets. No balance changes.

## Acceptance criteria
- [x] Fresh solo Reaver seed 35 leaves floor 5 despite the fleeing slate hound.
- [x] Progressed Vanguard, Lorekeeper, Reaver and Outrider seed 11 with Quick to quaff, Finisher, Treasure hunter and Softens targets leaves floor 6 on the way home.
- [x] Fixed maps cover ordinary pursuit and the safety rule on both routes. Verify unchanged fresh solo hashes and replay both affected configurations.

## Log
- 2026-12-18: Nate approved the AI fixes from the ETH-166 report. Codex started ETH-349 for M5.5 Wave 13 on `eth-166-ai-loops` from main at `c68a8e0`, worktree `.claude/worktrees/eth-166-ai-loops`. High peer priority for AI decisions.
- 2026-12-18: Reproduced both 6,000-step caps and four failing map tests before the fix. In `edddff0`, Charge and Finisher check the existing floor budget condition and route before starting another pursuit. The tests cover Berserker, Reckless and Finisher, including Finisher on ascent, and verify pursuit resumes without a known route.
- 2026-12-18: T0 against `c68a8e0` matched all 20 fresh solo hashes. Compared the following smoke runs with the ETH-166 baseline on the same seeds. Only the two capped runs changed. No caps remained. The extended 200-seed suites stay on hold.
  - Fresh solo Reaver seeds 31–50 had 19 wins and one wipe. Seed 35 left floor 5 after the safety rule activated on turn 2,716 and won in 4,736 steps (4,759 turns). One later flee warning on floor 10 resolved.
  - Progressed seeds 1–20 with `--classes vanguard,lorekeeper,reaver,outrider --habit-slots 4 --habit quick_to_quaff,finisher,treasure_hunter,softens_targets` had 20 wins. Seed 11 retained the two earlier retreat warnings, gathered the three survivors on floor 6 and won in 4,661 steps (4,670 turns).
- 2026-12-18: `npm run check` passed typechecking, lint and all 3,796 tests in 304 files.
- 2026-12-18: Codex opened [PR #307](https://github.com/nk3668/ethuathia/pull/307) into main at Nate’s request. Self-review of `5d197ff` against `c68a8e0` found no blockers. The route uses party knowledge and the existing grace period. Save data, loot decisions and random streams are unchanged. High peer priority for AI rules. Nate explicitly waived independent review for ETH-349 and requested merge. Wave 13 continues with the ETH-166 balance trials separately.
