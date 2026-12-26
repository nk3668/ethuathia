---
id: ETH-432
title: Tune Reach guards and patrols separately from the floor
type: feature
status: in-progress
priority: P2
milestone: M6
epic: tools-balance
size: M
depends_on: [ETH-427, ETH-406]
assignee: codex
created: 2026-12-25
updated: 2026-12-26
---

## Summary

ETH-427 increased Old Delve room budgets, leaving Reaches on their original counts. Give Reach enemies their own population and patrol multipliers. Keep the main dungeon's full budget even if a Reach is sealed or skipped. This focused follow-up leaves the broader ETH-299 capstone deferred.

## Acceptance criteria

- [ ] Scale guards, ambushes and patrolling enemies from each Reach's existing area formula. Round once. Apply only the patrol multiplier to Vault patrols and Grove predators. Keep one Crucible Guardian, its tender cap and the triggered Trial Hall fight.
- [ ] Keep the floor budget, gate placement, chart requirements, rewards and return waves independent. No new player setting, save shape or migration. Use deterministic generation and respect placement limits and disabled monsters.
- [ ] Compare 1× with 1.25× and 1.5×, including the separate patrol option and a +1 Danger experiment. Report XP, loot and survival on matched seeds. Prefer a modest increase that keeps the detour worth taking. Avoid changing both strength and density without evidence.
- [ ] Test both dungeon sizes, safe placement, reproducibility and the disabled case. Run content validation, the project check, 20-seed identity with sections disabled and smoke runs with charts. Update design notes and record remaining risks.

## Log

- 2026-12-25 — Nate requested implementation of the independent scaling recommendation and a PR, with Sol making the code changes. Codex and GPT-6.2 Sol on `eth-432-reach-scaling` in `.claude/worktrees/eth-432`, standalone M6 follow-up based on main at `5df94b8a` alongside the separately assigned wave 2. High peer priority for generation, balance and seeded outcomes. No extended runs.
- 2026-12-26 — Resumed implementation. Wave 2 already uses ETH-430 and ETH-431. This separate branch targets main alongside #425.
