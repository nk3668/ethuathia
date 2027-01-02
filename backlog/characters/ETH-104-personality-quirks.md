---
id: ETH-104
title: Personality quirks
type: feature
status: idea
priority: P3
milestone: M7
epic: characters
size: M
depends_on: [ETH-068, ETH-119, ETH-121, ETH-482]
created: 2026-11-18
updated: 2027-01-01
---

## Summary
Adventurers gain quirks from experience (afraid of spiders after nearly dying to one, greedy, reckless). Quirks nudge the AI.

## Why
Idea accepted in Nate's interview answers (2026-11-18).

## Acceptance criteria
- [ ] Quirk definitions and triggers
- [ ] AI weightings per quirk, explained in the trace

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-19: Added ETH-119 (adventurer records), ETH-121 (shared conditions) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M5 to M7 in the backlog reorganization by theme.
- 2027-01-01: M7 planning with Nate. Wave 2, Codex lane. Kept in M7 by Nate. Nothing grants traits today, and descendants (ETH-126) inherit one, so this comes first.
- 2027-01-01: Nate: each quirk is purely good or purely bad. The [design page](../../docs/design/m7-lineage.html) has the rules and a starting set; this item's spec settles the numbers.
