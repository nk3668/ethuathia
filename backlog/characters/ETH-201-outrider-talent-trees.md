---
id: ETH-201
title: "Outrider talent trees: Marksman, Pathfinder and Skirmisher"
type: content
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The Outrider's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Marksman:** ranged attacks: volley, a pinning shot that roots
- **Pathfinder:** scouting and evasion; should make the Scout role worth taking
- **Skirmisher:** mobility: an escape roll, a hamstring that slows

## Acceptance criteria
- [ ] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [ ] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [ ] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [ ] A default build for random recruits, and a check that the class's default tactics still fit it (ETH-038)
- [ ] Codex, tooltip and log text for every node and ability
- [ ] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with a full default build

## Notes
- Balance waits for the M4 capstone (ETH-146).

## Log
- 2026-12-04: Created from M4 planning with Nate.
