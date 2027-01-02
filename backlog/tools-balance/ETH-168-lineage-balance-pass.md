---
id: ETH-168
title: Lineage balance pass
type: chore
status: idea
priority: P2
milestone: later
epic: tools-balance
size: M
depends_on: [ETH-068, ETH-069, ETH-124, ETH-125, ETH-483, ETH-484, ETH-485, ETH-486]
created: 2026-11-24
updated: 2027-01-01
---

## Summary
Check that heirlooms, retired veterans, ghost allies and descendants make a long-lived guild stronger without making new players' runs trivial or old guilds' runs dull.

## Why
The milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1). Lineage adds power that compounds across runs.

## Acceptance criteria
- [ ] The harness can simulate a multi-run campaign, carrying the profile between runs
- [ ] Power growth across a campaign stays inside a written target curve
- [ ] T3 acceptance sweep recorded in the Log

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2027-01-01: M7 planning with Nate. Moved to `later` (Nate). M7 closes with a milestone review (ETH-488) instead. Lineage ships with provisional numbers until this runs.
