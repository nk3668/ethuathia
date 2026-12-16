---
id: ETH-320
title: Break the flee and rush loop against a faster ranged kiter
type: bug
status: in-progress
priority: P1
milestone: M5.5
epic: adventurer-ai
size: M
depends_on: []
created: 2026-12-15
updated: 2026-12-16
---

## Summary
A party can spend 14,000 turns on one floor running from a single elite swarm that is faster than it and keeps range. Break that loop so the party either fights the kiter or moves on.

## Why
This was found in the Underfold smoke for ETH-315 (Wave 4, 20 seeds against 9751d5f). Turn-cap runs went from 1 to 3. Both new ones are this loop:
- **Seed 10**, Fathoms floor 17, turns 11424 to 25638: an elite Cinder-gnats swarm with Swift and Hexspitting.
- **Seed 3**, Grove floor 13, turns 6733 to 21412: an elite Pollen-mites swarm with the same two templates.

In both, the party keeps flipping between flee and `rush_caster`:
- Flee ends only at 60% HP or after 12 calm turns.
- The kiter's hex and burn keep the party's HP below 60%.
- The kiter is faster than the party, so the party can neither catch it nor shake it.
- No kills happen, and stuck detection does not fire.

This is the "readable, competent baseline" of CLAUDE.md §5.3, and the stalemate class from M4. The Deepkin and Grove content only made fast swarms more common. Seed 3 still loops with every Deepkin removed.

## Acceptance criteria
- [ ] On a fixed-seed hand-built map, a party faced with a faster, range-keeping hexer stops the flee/rush alternation within a bounded number of turns, and fights or leaves.
- [ ] Underfold seeds 3 and 10 (as of the ETH-315 merge) no longer hit the turn cap on these floors.
- [ ] A long flee/rush alternation with no kills shows up in stuck detection or the trace.
- [ ] T0: if the Old Delve changes, the change is explained (an AI change may move hashes; get Nate's OK).

## Notes
Options (the spec picks one):
- After N turns of fleeing from a kiter it can't shake, flee gives up and the party fights it.
- Hysteresis between flee and `rush_caster`.
- Count a long flee/rush alternation with no kills as stuck.
- Content guard (separate call for Nate): keep Hexspitting off swarms by giving the template a `families` list (`src/content/monsterTemplates.ts`). A swarm is a pack sharing a tile, so kiting doesn't suit it. This changes Old Delve spawns, so T0 is not identical.
- Weaker stopgaps: drop Swift from swarms, or lower the Cinder-gnats' base speed of 115.

Diagnosis scripts (scratch, not committed) were run by the ETH-315 builder on 2026-12-15.

## Log
- 2026-12-15: Created from the ETH-315 smoke diagnosis (Wave 4). Milestone and wave are for Nate to place; ETH-166 should not run its suites with this open.
- 2026-12-16: Nate placed it in M5.5 Wave 5 as a third item (lane C, branch eth-320-kiter-chase-loop off m55-wave-5). Started; the spec picks the fix.
