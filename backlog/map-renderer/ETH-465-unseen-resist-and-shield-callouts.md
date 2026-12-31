---
id: ETH-465
title: Hide resist and shield callouts for events out of the party's sight
type: bug
status: pending-review
priority: P3
milestone: M6.2
epic: map-renderer
size: S
depends_on: [ETH-345]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
A `RESIST`, `IMMUNE` or shield callout can appear over a monster for something that happened before the party saw it.

## Why
In `src/ui/map/vfxExtract.ts`, the `statusResisted` and `shieldAbsorbed` cases don't check `ev.visible`. An event marked `visible: false` that arrives in the same batch as the sighting still gets its callout. ETH-345 fixed the same gap for `statusApplied`. Found by reading the code, not reproduced.

## Acceptance criteria
- [ ] `statusResisted` and `shieldAbsorbed` events with `visible: false` show no callout.
- [ ] Every other case in `vfxExtract.ts` whose event can carry `visible: false` is checked for the same gap.
- [ ] Callouts for events in sight, and for party members, are unchanged.

## Notes
Tests go in `test/ui/mapVfx.test.ts`, beside the ones from ETH-345.

## Log
- 2026-12-28: Filed from ETH-345 (M6.1 wave 1).
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claimed for M6.2 Swarm A (ETH-465, ETH-470, ETH-472, ETH-473); branch `eth-465`, worktree `C:\Users\NatePC\ethania\.claude\worktrees\eth-465`.
