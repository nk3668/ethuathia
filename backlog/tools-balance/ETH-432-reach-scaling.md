---
id: ETH-432
title: Tune Reach guards and patrols separately from the floor
type: feature
status: done
priority: P2
milestone: M6
epic: tools-balance
size: M
depends_on: [ETH-427, ETH-406]
assignee: codex
created: 2026-12-25
updated: 2026-12-28
---

## Summary

ETH-427 increased Old Delve room budgets, leaving Reaches on their original counts. Give Reach enemies their own population and patrol multipliers. Keep the main dungeon's full budget even if a Reach is sealed or skipped. This focused follow-up leaves the broader ETH-299 capstone deferred.

## Acceptance criteria

- [x] Scale guards, ambushes and patrolling enemies from each Reach's existing area formula. Round once. Apply only the patrol multiplier to Vault patrols and Grove predators. Keep one Crucible Guardian, its tender cap and the triggered Trial Hall fight.
- [x] Keep the floor budget, gate placement, chart requirements, rewards and return waves independent. No new player setting, save shape or migration. Use deterministic generation and respect placement limits and disabled monsters.
- [x] Compare 1× with 1.25× and 1.5×, including the separate patrol option and a +1 Danger experiment. Report XP, loot and survival on matched seeds. Prefer a modest increase that keeps the detour worth taking. Avoid changing both strength and density without evidence.
- [x] Test both dungeon sizes, safe placement, reproducibility and the disabled case. Run content validation, the project check, 20-seed identity with sections disabled and smoke runs with charts. Update design notes and record remaining risks.

## Log

- 2026-12-25 — Nate requested implementation of the independent scaling recommendation and a PR, with Sol making the code changes. Codex and GPT-6.2 Sol on `eth-432-reach-scaling` in `.claude/worktrees/eth-432`, standalone M6 follow-up based on main at `5df94b8a` alongside the separately assigned wave 2. High peer priority for generation, balance and seeded outcomes. No extended runs.
- 2026-12-26 — Resumed implementation. Wave 2 already uses ETH-430 and ETH-431. This separate branch targets main alongside #425.
- 2026-12-26 — Sol implemented the six builders, Cartographer wording and tests in `32b34e8d`. Chose 1.25× guards and ambushes, 1.5× patrol members, no Danger increase. The Vault keeps one patrol. Its species may change because the section RNG also draws the sentries. The floor and Vault loot streams stay independent.
- 2026-12-26 — Integrated #425 at `0d19da0b` into `6c081c14`. Content validation and `npm run check` passed (6,022 tests in 456 files). Headless Edge checked risk and Fragment copy on all seven charts in Town and the Codex with no console or network issues.
- 2026-12-26 — Compared `6c081c14` to `0d19da0b` on Old Delve seeds 1–20. With sections disabled, all 20 hashes matched, including the same budget hit on seed 14. With fresh Vanguard pairs, open charts and live appearance rolls, wins went from 5 to 7 and wipes from 15 to 13 with no caps. Before wave 2, wins went from 7 to 5. See [the balance notes](../../docs/DIFFICULTY_PHILOSOPHY.md#45-optional-reach-populations-eth-432) for the matched experiments and limits. Extended runs remain deferred.
- 2026-12-26 — Opened [PR #426](https://github.com/nk3668/ethuathia/pull/426) against main. Reviewed `d44487b1` against `0d19da0b`. All 25 published files matched the reviewed changes. Checked count rounding, placement, sealed gates, the loot stream, saved sections and chart descriptions against the criteria and verification above. No actionable findings, comments, inline threads or reported CI checks. High priority for independent review because seeded populations and existing test expectations change.
- 2026-12-28 — Independently reviewed by Gemini / Antigravity on PR #426. Merged `origin/main` (`d3f4a45a`, M6 Waves 3–8) into `eth-432-reach-scaling`, preserving ETH-310 (Elder Grove keepers), ETH-351 (legendaries), ETH-431 (Surveyor's case copy), and Waves 3–8 docs/backlog. Remediated 2 minor findings: capped `postPatrol` count to `tiles.length` in `treasureVault.ts` (with regression test) to prevent ring wrap-around at extreme patrol multipliers, and aligned `CRUCIBLE_TENDERS` comment in `src/content/coldCrucible.ts`. Re-verified gates and 20-seed sims against current main; approved and closed for merge per Nate's instruction.
