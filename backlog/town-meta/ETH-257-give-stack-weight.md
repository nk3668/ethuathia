---
id: ETH-257
title: Count stack weight once in Give controls
type: bug
status: done
assignee: codex
priority: P1
milestone: M5.4
epic: town-meta
size: S
depends_on: [ETH-216]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Use the stack weight supplied by the inventory snapshot when checking recipient capacity.

## Why
Two one-weight potions fit in two free units. GiveControls multiplies the stack total by quantity again and requires four.

## Acceptance criteria
- [x] With an adjacent ally and two free units, both Now and At next stairs allow two one-weight potions.
- [x] With only one free unit, the same full-stack transfer is refused and the hint reports the available capacity.
- [x] Cover exact capacity, insufficient room and a single item in UI tests. Confirm the controls agree with the simulation.

## Notes
Compare src/ui/shell/GiveControls.tsx with itemWeight in src/sim/items/instance.ts and the ItemView mapping in src/sim/items/index.ts.

## Spec

GiveControls compares free capacity directly with ItemView.weight, which already includes the whole stack. With Bucket Brigade and an adjacent ally, Now and At next stairs both allow two one-weight potions at two free units. With one free unit both refuse and report the available room. Keep adjacency for Now and the capacity recheck at stairs. ETH-256 handles quantity selection separately.

Mount the controls with fixed-seed snapshots for exact fit, insufficient capacity and one item. Check both buttons and hints against simulation validation. Run npm run check and inspect the UI and browser console. No simulation, snapshot or save changes. No balance run or open design choices.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 1 on m54 (ETH-257 and ETH-258). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-11: Codex claimed M5.4 Wave 1 (ETH-257 and ETH-258) for reproduction and spec review on m54-eth-257 in ../m54-eth-257, targeting m54. Implementation awaits Nate’s spec approval.
- 2026-12-11: Nate approved GPT-6.2 Sol for small items. Seed 3 reproduced both UI refusals at two free units while the sim accepted. One free unit and single-item controls agreed. Spec awaits Nate's approval.
- 2026-12-11: Nate approved the spec and authorized implementation.
- 2026-12-12: Fixed Give capacity to use the snapshot stack weight. Focused UI and handover verification passed, 22 tests across 2 files.
- 2026-12-12: [PR #234](https://github.com/nk3668/ethuathia/pull/234) targets m54. npm run check passed on a175407 (3,108 tests). Local Vite in headless Edge confirmed both buttons and the capacity hint across all three scenarios without console errors. UI-only, no balance run required. Awaiting independent review. Wave 2 (ETH-256 and ETH-259) stays unclaimed until Wave 1 closes and context resets.
- 2026-12-12: Addressed PR #234 feedback by building recipient inventory with normal stack limits and checking the accessible hint without depending on its wrapper punctuation. Focused Give controls and handover verification passed, 22 tests across 2 files.
- 2026-12-12: Codex signed off 649a395 after feedback. Nate directed Codex approval and merge for Wave 1 in place of separate independent review. PR #234 into m54. Full check passed (3108 tests). Next after context reset is Wave 2, ETH-256 and ETH-259.
