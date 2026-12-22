---
id: ETH-376
title: Let the party decide when to enter, explore and leave a bonus section
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
Teach the party what to do at an open gate: when to go in, how to gather, and when to leave. Split from ETH-303, which builds the gate.

## Why
Give players control over optional detours without making idle parties wait. See the [bonus sections page](../../docs/design/m56-bonus-sections.html), "When the party goes in".

## Acceptance criteria
- [ ] The party considers an open section once the stairs down are known and no enemy is in sight, gathers at the gate and goes in together.
- [ ] The stance decides: *Steady*, *Plunder* and *Reckless* enter all; *Cautious* enters at 70% combined HP or more, and the Elder Grove when anyone is below 70%; *Delve* and *Fall back* enter none. The trace gives the reason for entering and for passing.
- [ ] A retreat order always wins. No new detours on the way home, and no going back in after fleeing.
- [ ] When the floor's time limit runs out, the party leaves. An opened section raises that limit by its share of the floor area.
- [ ] A possessed adventurer can enter any open section whatever the stance, and the others follow the formation as usual.
- [ ] Test entered and skipped routes on the same seed for every stance, including return visits, a mid-run reload and the trip home. No new stuck cases at the gate.
- [ ] Runs without an open section replay exactly as before (T0).

## Notes
- Built and tested on ETH-302's test section: no real type exists until Wave 14.
- Using what a section holds is a rule of its own, supplied by each section item. The baseline only seeks out fountains (ETH-116).
- Update the "Order of work" and "Who builds what" lines on the bonus sections page, and republish it in the same change.
- Peer review: High (AI rules).
- From ETH-303: `followsIntoSection` (`src/sim/floors/rules.ts`) already brings the party in behind a possessed lead. The filters to lift are the `openedSectionTest` calls. See "Bonus sections" in `docs/ARCHITECTURE.md`.
- From the Wave 12 browser check: a chart bought during a run doesn't count until the next one, but the locked gate still says "It needs Vault Plans, sold by the Cartographer" to a guild that now owns it. Say that it applies from the next run.

## Log
- 2026-12-22: Split from ETH-303 in the M5.6 replan (Nate). Planned for Wave 13.
