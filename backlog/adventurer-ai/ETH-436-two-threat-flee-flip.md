---
id: ETH-436
title: "Stop a fleeing adventurer switching between two threats"
type: bug
status: pending-review
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
assignee: codex
created: 2026-12-26
updated: 2026-12-29
---

## Summary
A hurt adventurer can step back and forth between two foes, fleeing first one and then the other, for about ten turns.

## Why
It wastes turns and looks like a mistake to the player. It sorts itself out, so it is a small problem.

## Acceptance criteria
- [ ] The case below no longer steps back and forth, and a fixed-seed test on a hand-built map fails without the fix.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- Seen in the Underfold, seed 8, solo, spore beds on, about turns 1147 to 1157, Warren floor 3.
- Spore beds only expose it: with their path cost at 2, 3 or 4 it happens, at 1 it does not. The flaw is in the flight between two threats.
- Related, but not the same: ETH-425 (giving up on one pursuer) and ETH-373 (a stale floor).
- Peer review: High (AI rules).

## Log
- 2026-12-26: Found by the ETH-325 build and review.
- 2026-12-28: Planned for M6.1 wave 4, Codex's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Codex started the wave 4 fix and seed 8 replay.
- 2026-12-29: Opened [PR #489](https://github.com/nk3668/ethuathia/pull/489) from eth-436 (.claude/worktrees/eth-436) into m61-wave-4 alongside ETH-335 and ETH-388. Scope and evidence checked on 577a1087. No findings or open threads.
