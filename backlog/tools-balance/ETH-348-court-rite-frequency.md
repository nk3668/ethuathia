---
id: ETH-348
title: Measure Rite of absolution in ordinary Hollow Court encounters
type: spike
status: ready
priority: P3
milestone: M6.1
epic: tools-balance
size: S
depends_on: [ETH-253]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-28
---

## Summary
Check how often Vow-keepers get a chance to cleanse allies in real Underfold runs and how often the rite succeeds.

## Why
PR #276 deferred this measurement. The controlled tests exercise `act.absolve_ally`, but the long-run report does not establish whether parties see the mechanic during play.

## Acceptance criteria
- [ ] Record the seed range, party setup, revision and number of runs reaching the Court in a short sample.
- [ ] Count Vow-keeper encounters, eligible afflictions, casts and successful cleanses. Distinguish absent targets from MP, cooldown or positioning limits.
- [ ] Summarize whether the behavior warrants a balance follow-up. Leave tuning to ETH-166 and keep any measurement code offline and deterministic.

## Notes
See `src/content/courtMonsters.ts:38–44,87–101` and `src/sim/combat/roleSpells.ts:120`. Count `ability.m_rite_of_absolution` separately from Warding rite. A small control-focused sample can supplement the normal party if it produces no opportunities.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#276](https://github.com/nk3668/ethuathia/pull/276).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
