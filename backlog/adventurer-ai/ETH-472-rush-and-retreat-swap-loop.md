---
id: ETH-472
title: Stop members rushing a caster and members retreating from swapping places
type: bug
status: ready
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-30
updated: 2026-12-30
---

## Summary
While the party is heading out, members who rush a caster and members who walk to the stairs can keep trading places in a corridor until stuck detection steps in.

## Why
Rush the caster (`act.rush_caster`) ranks above the retreat (`act.retreat_run`), so members in the caster's reach turn toward it while the others walk away from it. In the trace the same members change between the two rules from turn to turn.

## Acceptance criteria
- [ ] The spec decides who gives way when the party is heading out and a caster has some of its members in reach.
- [ ] A fixed-seed test on a hand-built map covers it, and fails without the fix.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- To see it, with ETH-457 in: `npm run sim -- --from 14 --seeds 1 --party 4 --stuck-by-rule`. Four Tanks in the Old Delve, floor 6, turns 4093 to 4103, against a tarn spitter. Three stuck events, and then the party walks on.
- ETH-336 may widen which foes Rush the caster answers to, so check this again after it.
- Peer review: High (AI rules).

## Log
- 2026-12-30: Found in a trace by the ETH-457 builder and filed by Claude. Not planned into a wave yet; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Its spec needs Nate's approval before it is built.
