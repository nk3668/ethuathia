---
id: ETH-413
title: Add the five route types and the signs that name them
type: feature
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-297]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Give each branch of a fork a route type with one risk and one reward, and show it on a sign at each staircase.

## Why
Route types make the choice at a fork worth making. See `docs/design/m57-route-forks.html`, "Five route types". Their risk pays in loot on the route, not through the Omen multiplier (Nate, 2026-12-24).

## Acceptance criteria
- [ ] Quiet, Laden, Blooded, Wakeful and Provisioned Way are typed content, validated at load, with the starting numbers from the page.
- [ ] Each fork rolls two different types from the run seed, on a stream of its own. Rematch gives the same two.
- [ ] A type applies to every floor of its branch, but not to the mini-boss itself or the return surge.
- [ ] Each staircase’s sign names its stratum, route type, risk and reward, and says that going down collapses the other. It never gives a stratum’s length or the hidden depth.
- [ ] Signs, tooltips, Codex entries and log messages use labels as well as color.
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Levers: `budgetMul`, `templateRamp`, `sleepChance`, `patrolMul`, `ood.chance`, `lootMagic` and the floor item counts. Omens and town bonuses stack with them.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 2.
- 2026-12-24: Leaving route types out of the return surge is built here, not in ETH-297 (already a criterion).
