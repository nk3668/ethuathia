---
id: ETH-484
title: Tavern - building, quest and Tier I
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
The Tavern opens through its own building quest and sells its Tier I nodes, starting with recruit quality.

## Why
Retirement jobs (ETH-124) and ballads (ETH-103) need the building. See `CLAUDE.md` §4 and §7.

## Acceptance criteria
- [ ] The Tavern quest is offered in the building chain and opens the building
- [ ] The Tier I nodes from the approved ETH-482 page work, except any the page gives to ETH-124
- [ ] Recruit quality nodes change new recruits only, never adventurers already on the roster
- [ ] Town panel, tooltips, Codex and log text
- [ ] With nothing owned, runs are unchanged (T0 identity check)

## Notes
- The design doc suggests "an adventurer survives five runs" as the quest. A contract lasts one run, so the spec must settle how that is counted.
- ETH-124 adds the job slot nodes.

## Log
- 2027-01-01: Created while planning M7 with Nate. Wave 2, Claude lane.
