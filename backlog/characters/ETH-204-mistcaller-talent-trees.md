---
id: ETH-204
title: "Mistcaller talent trees: Wellspring, Pyre and Undertow"
type: content
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-198, ETH-209, ETH-218, ETH-219]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
The Mistcaller's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Wellspring:** heals over time on one ally, then several. Capstone: a spring on the floor that heals allies standing in it
- **Pyre:** fire damage: bolts, burns, area fire, a fear from fire
- **Undertow:** water control and protection: chill, root, push back, a water ward

## Acceptance criteria
- [ ] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [ ] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [ ] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [ ] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [ ] Codex, tooltip and log text for every node and ability
- [ ] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- Names confirmed by Nate (2026-12-04).
- Balance waits for the M4 capstone (ETH-146).
- Uses ETH-218's conditional modifier (Fuel the Blaze) and status removal (Purify, Cleansing Spring). Wellspring needs ground zones (ETH-209).
- Smoke runs use ETH-217's `--talents random:40` flag, so land ETH-217 first or field explicit builds.

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the shared mechanics moved to ETH-218, and this item now depends on it instead of on ETH-200 and ETH-201.
- 2026-12-05: Now also depends on ETH-219 (ground zone follow-ups from the ETH-209 review): Wellspring needs faster tile targeting, and any Pyre or Undertow zone that hits everyone in it needs the friendly-fire fix.
