---
id: ETH-257
title: Count stack weight once in Give controls
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.4
epic: town-meta
size: S
depends_on: [ETH-216]
created: 2026-12-11
updated: 2026-12-11
---

## Summary
Use the stack weight supplied by the inventory snapshot when checking recipient capacity.

## Why
Two one-weight potions fit in two free units. GiveControls multiplies the stack total by quantity again and requires four.

## Acceptance criteria
- [ ] With an adjacent ally and two free units, both Now and At next stairs allow two one-weight potions.
- [ ] With only one free unit, the same full-stack transfer is refused and the hint reports the available capacity.
- [ ] Cover exact capacity, insufficient room and a single item in UI tests. Confirm the controls agree with the simulation.

## Notes
Compare src/ui/shell/GiveControls.tsx with itemWeight in src/sim/items/instance.ts and the ItemView mapping in src/sim/items/index.ts.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 1 on m54 (ETH-257 and ETH-258). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-11: Codex claimed M5.4 Wave 1 (ETH-257 and ETH-258) for reproduction and spec review on m54-eth-257 in ../m54-eth-257, targeting m54. Implementation awaits Nate’s spec approval.
