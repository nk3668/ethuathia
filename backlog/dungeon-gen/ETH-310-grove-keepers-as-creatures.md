---
id: ETH-310
title: Turn the Elder Grove keepers into neutral or friendly creatures
type: feature
status: in-progress
assignee: codex
priority: P2
milestone: M6
epic: dungeon-gen
size: M
depends_on: [ETH-305]
created: 2026-12-14
updated: 2026-12-26
---

## Summary
In M5.6 the Elder Grove's keepers (ETH-305) are scenery around an ETH-116 encounter, not creatures. Make them real neutral or friendly creatures: they can be seen moving, predators can threaten them and the party can protect them.

## Why
Nate (2026-12-14): keep them simple for now, change them in M6. Living keepers make the grove feel like a place, and add a protect-the-keepers choice.

## Acceptance criteria
- [ ] The sim gets the factions it needs: hostile, party and neutral, with clear rules for targeting, area effects, aggro and Focus options (§5.2) such as *Protect allies*.
- [ ] Keepers are creatures with their own behavior (stay in the clearing, flee predators). Their offer still runs through the ETH-116 encounter.
- [ ] Decide what happens if a keeper dies (the offer is lost, or another keeper takes over) and log it.
- [ ] Check that the faction work also serves allied creatures and ghosts in M7.

## Log
- 2026-12-14: Created from the M5.5 review with Nate.
- 2026-12-25: Nate kept this in M6. M6 wave 7, beside ETH-225 (Nate approved the wave plan).
- 2026-12-26: Codex claimed ETH-310 for specifications in M6 wave 7 (ETH-225 and ETH-310), branch `eth-310` in `.claude/worktrees/eth-310` from and into `m6-wave-7`. Nate chose one independent review on the combined wave PR. Spec approval pending.
- 2026-12-26: Nate chose two or three friendly keepers. Once the party enters the Grove, they can leave shelter and fight monsters. The party cannot harm them. Protect allies puts adventurers first. Any survivor preserves the full offer.
