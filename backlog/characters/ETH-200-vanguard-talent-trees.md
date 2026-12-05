---
id: ETH-200
title: "Vanguard talent trees: Bulwark, Warlord and Breaker"
type: content
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-209]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
The Vanguard's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Bulwark:** tanking: taunt, shield wall, guard an ally
- **Warlord:** party shouts and buffs
- **Breaker:** damage and control: shield-bash stun, armor-breaking debuff

## Acceptance criteria
- [ ] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [ ] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [ ] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [ ] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [ ] Codex, tooltip and log text for every node and ability
- [ ] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- The ETH-088 spec uses this item's draft as its sample class.
- Balance waits for the M4 capstone (ETH-146).
- **Builds three shared mechanics** (design page, "New mechanics"): the one **conditional modifier** in the talent bundles (Bully first; the other tree items reuse it, Nate 2026-12-05), the **self would-fall trigger** (Unyielding) and the **kill hook that cuts cooldowns** (Breaker's Rhythm).
- Last Bastion catches any lethal damage, damage-over-time ticks included (Nate, 2026-12-04).

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. This item builds the single conditional modifier. There is no default build: ETH-217 rolls recruit builds.
