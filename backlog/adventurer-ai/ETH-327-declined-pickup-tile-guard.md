---
id: ETH-327
title: Remember a declined pickup tile so act.pick_up cannot loop back to it
type: chore
status: dropped
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-319]
created: 2026-12-16
updated: 2026-12-24
---

## Summary
When an adventurer reaches a remembered item and `act.pick_up` declines the real item underfoot, remember that tile's items as declined (until the pack changes, or for the rest of the floor), so any future mismatch between memory and the real item cannot become a walk-there, step-away loop.

## Why
ETH-319 fixes the known cause (the party's item memory dropped enchantments, affixes, artifact and blessed). This guard is defense in depth for mismatches nobody has found yet. Design: `CLAUDE.md` §5.3 (inventory, stuck detection, a baseline that never loops).

## Acceptance criteria
- [ ] A declined item is not targeted again by `act.pick_up` from a distance until the chosen condition clears (scope decided at spec time: until the pack changes, or for the rest of the floor).
- [ ] Hand-built sim test: a deliberately mismatched memory entry causes no oscillation and no stuck event.
- [ ] Save impact checked (new optional `AiMemory` state); T0 identity on the Old Delve.

## Notes
- Touches `src/sim/ai/engine.ts` or `src/sim/items/rules.ts` (`ACT_PICK_UP`).
- Split out of ETH-319 on Nate's answer to ETH-319 question 1 (2026-12-16).

## Log
- 2026-12-16: Created from ETH-319's spec question 1 (Nate: memory fix only in ETH-319; the guard becomes its own idea item). Not placed in a wave.
- 2026-12-24: ETH-296 found an endless run with this symptom; the cause is not traced yet. A lone survivor steps between a pickup and the stairs on Underfold floor 6 until the 25,000-step cap, and the floor net does not break it. The app has no cap, so there only Retreat ends it. To see it: `npm run sim -- --from 2 --seeds 1 --dungeon underfold --preset progressed --party 4 --bonus-sections all --stuck-by-rule`. The run is the same on `main` before Wave 18.
- 2026-12-24: That run is now ETH-407, to be fixed before Wave 19. Its spec decides whether it absorbs this item.
- 2026-12-24: Dropped: folded into ETH-407 as its change 3 (Nate).
