---
id: ETH-259
title: Wake sleeping packmates on lethal spell damage
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4
epic: bestiary
size: S
depends_on: [ETH-097, ETH-037]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Wake a sleeping group when a spell kills the targeted sleeper in one hit.

## Why
The cast resolution loop alerts surviving targets but sends lethal damage straight to killActor. Surviving packmates can sleep through the kill.

## Acceptance criteria
- [ ] Use a seeded encounter with a sleeping group and a lethal non-strike spell. Verify surviving packmates wake even when incidental noise would fail.
- [ ] Verify the same group response for a nonlethal hit. Unrelated groups receive no guaranteed wake.
- [ ] Assert one kill, correct caster credit and no duplicate wake events for a multi-effect spell.

## Notes
Compare the final affected-target loop in src/sim/abilities/cast.ts with alertMonsterOnDamage in src/sim/combat/groupAi.ts and the group handling in wake.ts.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 2 on m54 (ETH-256 and ETH-259). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-12: Codex claimed M5.4 Wave 2 (ETH-256 and ETH-259) for reproduction and spec review on m54-eth-259 in .claude/worktrees/m54-eth-259, targeting m54. Implementation awaits Nate’s spec approval.
