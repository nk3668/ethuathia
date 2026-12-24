---
id: ETH-417
title: Add Cartographer scouting for route forks
type: feature
status: idea
priority: P2
milestone: M5.7
epic: town-meta
size: S
depends_on: [ETH-298, ETH-301]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Two Cartographer nodes, bought with Chart Fragments, that tell the party more about a fork.

## Why
Lets players plan a route sooner. Split from ETH-298. See `docs/design/m57-route-forks.html`, "How the party chooses".

## Acceptance criteria
- [ ] The first node shows a fork’s two signs as soon as the party enters the stratum above it.
- [ ] The second adds each branch’s monster families and mini-boss to its sign.
- [ ] Neither shows a stratum’s length, the fork’s floor number or the hidden depth.
- [ ] Names and prices agreed with Nate in the spec. `docs/design/town-trees.html` is updated and its artifact republished.
- [ ] Existing exploration talents and the Collapsed Survey still work as documented.

## Notes
A prerequisite gates a node’s first rank only. Check whether showing a fork early says too much about the length of the stratum above it.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
