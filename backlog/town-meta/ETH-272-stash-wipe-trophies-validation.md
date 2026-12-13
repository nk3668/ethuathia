---
id: ETH-272
title: "Allow stash-backed Trophies on wipes in checkRunResult"
type: bug
status: idea
priority: P1
milestone: M5.4.1
epic: town-meta
size: S
depends_on: [ETH-245]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Permit positive converted.trophies on a wipe when backed by the Quartermaster's Cache half-price stash sale.

## Why
ETH-245 intentionally sells sellable items in the party stash at half price for Trophies on a wipe (`stashSale` in `src/sim/items/sale.ts:55-62`), and `runResult` (`src/sim/run/end.ts:303-310`) puts `stash.trophies` into `RunResult.converted.trophies`. However, `checkRunResult` (`src/meta/runResult.ts:52-56`) still rejects any positive `converted` entry on `outcome === 'wipe'`, causing `applyRunResult` (`src/meta/profile.ts:35-37`) to throw `RangeError` inside `App.tsx:52-58` before banking currency, saving the profile, or showing the Run Summary. See `CLAUDE.md` §3.

## Acceptance criteria
- [ ] Update `checkRunResult` (`src/meta/runResult.ts`) so positive `converted.trophies` on a `'wipe'` is valid when backed by `extras['run.stash']` (and bounded to `extras['run.stash'].trophies`), while still rejecting unbacked or non-trophy positive conversions on wipes.
- [ ] Add an integration test passing `runResult(state)` from a Quartermaster's Cache wipe with sellable stash items into `applyRunResult` without throwing.

## Notes
Source: PR #231 (`ETH-245`, finding `S9-01`).
- Files: `src/sim/items/sale.ts:55-62`, `src/sim/run/end.ts:303-310`, `src/meta/runResult.ts:52-56`, `src/meta/profile.ts:35-37`, `src/ui/App.tsx:52-58`.
- Repro: Start a run with `RunConfig.stash: 1`, place sellable gear or potions worth >= 20 value in `state.domains.items.stash`, wipe, and call `applyRunResult(newProfile(), runResult(state))`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
