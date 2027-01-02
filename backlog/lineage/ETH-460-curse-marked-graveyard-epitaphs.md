---
id: ETH-460
title: Record accepted mid-run curses in Graveyard epitaphs
type: feature
status: idea
priority: P3
milestone: M7
epic: lineage
size: S
depends_on: [ETH-068, ETH-105]
created: 2026-12-27
updated: 2027-01-01
---

## Summary
Record accepted mid-run rare curses (from ETH-105) in fallen adventurers' Graveyard epitaphs and career history (for example, "Fell beneath the Glass Pact on floor 6").

## Why
Thematic follow-up requested by Nate during ETH-105 spec review (2026-12-27). Strengthens adventurer stories and run memory (`CLAUDE.md` §1 and §7).

## Acceptance criteria
- [ ] Fallen adventurer records capture active mid-run curses at the time of death (with profile slice migration if stored shape changes)
- [ ] Graveyard epitaphs and run summary lines reference notable rare curses when present

## Notes
- Coordinate with ETH-068 (Graveyard tab) and ETH-103 (Bard's ballads) when M7 specs are drafted.

## Log
- 2026-12-27: Created as a thematic follow-up from ETH-105 (Nate liked the idea during Wave 8 spec review).
- 2027-01-01: M7 planning with Nate. Wave 2, Codex lane, in one PR with ETH-271. Both change the adventurer record, so they share one migration.
