---
id: ETH-233
title: Second dungeon balance pass (M5.5 capstone)
type: chore
status: idea
priority: P2
milestone: M5.5
epic: tools-balance
size: M
depends_on: [ETH-230, ETH-231, ETH-232, ETH-137, ETH-138, ETH-139, ETH-140]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
Set the second dungeon's target bands and tune it to them, without moving the Old Delve (ETH-166 balances that).

## Why
The milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1). The second dungeon is meant to be much harder than the first, so it needs its own bands in §2 ("Later dungeons and opt-in escalation").

## Acceptance criteria
- [ ] Target bands for the second dungeon written in `docs/DIFFICULTY_PHILOSOPHY.md` §2 and agreed with Nate (win rate by party size, depth reached, return-trip lethality, currency per hour against the Old Delve).
- [ ] T3 sweep on the second dungeon recorded in §9.2. The Old Delve's numbers are unchanged.
- [ ] Death causes spread across the deep families, with no single outlier; no stalemate turn caps above the Old Delve's rate.

## Log
- 2026-12-08: Created in M5 planning with Nate.
