---
id: ETH-484
title: Tavern - building and Tier I
type: feature
status: idea
priority: P2
milestone: M7
epic: town-meta
size: M
depends_on: [ETH-068, ETH-093, ETH-482]
created: 2027-01-01
updated: 2027-01-01
---

## Summary
The Tavern opens by itself the first time anyone survives five runs, and sells its Tier I nodes, starting with recruit quality.

## Why
Retirement jobs (ETH-124) and ballads (ETH-103) need the building. See `CLAUDE.md` §4 and §7.

## Acceptance criteria
- [ ] The Tavern opens the first time any adventurer survives five runs, with a notice. A save that already has one opens it after the next run
- [ ] The Tier I nodes from the approved ETH-482 page work, except any the page gives to ETH-124
- [ ] Recruit quality nodes change new recruits only, never adventurers already on the roster
- [ ] Town panel, tooltips, Codex and log text
- [ ] With nothing owned, runs are unchanged (T0 identity check)

## Notes
- It needs a new kind of milestone that reads adventurer records (`src/content/milestones.ts`, `src/meta/milestones.ts`).
- ETH-124 adds the job slot nodes.

## Log
- 2027-01-01: Created while planning M7 with Nate. Wave 2, Claude lane.
- 2027-01-01: Nate: the Tavern opens by itself, with no quest.
