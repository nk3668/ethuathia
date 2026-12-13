---
id: ETH-272
title: "Allow stash-backed Trophies on wipes in checkRunResult"
type: bug
status: done
assignee: antigravity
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
- [x] Update `checkRunResult` (`src/meta/runResult.ts`) so positive `converted.trophies` on a `'wipe'` is valid when backed by `extras['run.stash']` (and bounded to `extras['run.stash'].trophies`), while still rejecting unbacked or non-trophy positive conversions on wipes.
- [x] Add an integration test passing `runResult(state)` from a Quartermaster's Cache wipe with sellable stash items into `applyRunResult` without throwing.

## Notes
Source: PR #231 (`ETH-245`, finding `S9-01`).
- Files: `src/sim/items/sale.ts:55-62`, `src/sim/run/end.ts:303-310`, `src/meta/runResult.ts:52-56`, `src/meta/profile.ts:35-37`, `src/ui/App.tsx:52-58`.
- Repro: Start a run with `RunConfig.stash: 1`, place sellable gear or potions worth >= 20 value in `state.domains.items.stash`, wipe, and call `applyRunResult(newProfile(), runResult(state))`.

## Spec

### Player-visible behavior
- Wiping with the Quartermaster's Cache unlocked and sellable stash items worth `>= 20` total base value (`>= 1` Trophy at half price, `VALUE_PER_TROPHY = 10`) no longer throws a `RangeError` inside `applyRunResult` when the run ends.
- The Trophies earned from the half-price stash sale (`converted.trophies`) bank cleanly into the profile (`(atRisk - lost) + converted`), the profile saves, and the Run Summary screen opens normally instead of aborting in `App.tsx`.
- Unbacked or non-trophy positive conversions on a wipe still fail validation as before.

### Scope & exact changes
- **`src/meta/runResult.ts` (`checkRunResult`)**:
  - Keep existing validation for `outcome`, `turns`, `deepestDepth`, `atRisk`, `lost`, `lost <= atRisk`, and `extras` (tighten `extras` check to also reject arrays: `typeof result.extras !== 'object' || result.extras === null || Array.isArray(result.extras)`).
  - Add a small local helper (e.g. `stashSaleTrophies(extras)` or `checkStashSale(stash, problems)`) to validate `result.extras['run.stash']` when `result.extras` is a valid plain record.
  - In the `result.outcome === 'wipe'` branch for `result.converted`:
    - For any key `!== TROPHIES` (`renown`, `favor:deity.*`), keep rejecting `n > 0` with `converted.${key} (${n}) cannot be positive on a wipe`.
    - For `key === TROPHIES` and `n > 0`, require a valid `extras['run.stash']` record and check `n` against `stash.trophies` (per Open Decision 1 and Open Decision 2). When missing, malformed, or exceeding `stash.trophies`, push a clear problem message onto `problems`.
- **No `src/sim/` changes needed**:
  - Verified in `src/sim/items/sale.ts:55-62` (`stashSale`) and `src/sim/run/end.ts:303-322` (`runResult`): `stashSale` already produces `StashSaleRecord` (`{ items, value, trophies, rate }`) exclusively on `'wipe'` when sellable stash items exist, and `runResult` already sums `stash?.trophies ?? 0` into `converted.trophies` and attaches `extras['run.stash']`.
- **No `src/meta/profile.ts`, `src/meta/slices/currencies.ts`, or `src/ui/` changes needed**:
  - `bankedFromRunResult` (`src/meta/runResult.ts:21-24`) already computes `(atRisk - lost) + (converted ?? {})`, and `App.tsx:52-58` already calls `applyRunResult`, `markBanked`, `save`, and `runEnded` once `checkRunResult` returns `[]`.

### Edge cases
- **Excess or unbacked `converted.trophies` on a wipe**: `converted.trophies > stash.trophies` (or `converted.trophies > 0` when `extras['run.stash']` is absent) is rejected.
- **Malformed `extras` or `extras['run.stash']`**: `extras` being `null`/non-object/array, or `extras['run.stash']` being `null`, an array, primitive, missing fields, or having non-integer/non-positive `items`, negative/non-finite `value`, negative/non-integer/`NaN` `trophies`, or non-positive/non-finite `rate` must be rejected rather than throwing or comparing against `NaN`.
- **Low-value stash on a wipe (`items > 0`, `value < 20`)**: `stashSale` returns `{ items, value, trophies: 0, rate: 10 }` and `runResult` omits `converted`. This must remain valid (`converted === undefined` or `converted.trophies === 0`).
- **Zero converted Trophies on a wipe without `run.stash`**: `checkRunResult({ ...emptyRunResult('wipe'), converted: { [TROPHIES]: 0 } })` must continue to return `[]` (existing test in `test/sim/goldConversion.test.ts:229`).
- **Non-trophy positive keys on a wipe**: `converted: { renown: 1 }` or `converted: { [favorKey('deity.dawn')]: 1 }` must still be rejected on a wipe even when a valid `extras['run.stash']` is present.
- **Victory and retreat runs**: `stashSale` returns `null` and `extras['run.stash']` is absent on victory/retreat; existing `converted` validation for gold, carried items, supplies, and favor is unchanged.

### Affected systems & save impact
- **Affected systems**: Meta run-result validation (`src/meta/runResult.ts`) and its callers (`applyRunResult` in `src/meta/profile.ts`, run-end banking in `src/ui/App.tsx`). No simulation or UI code changes.
- **Save impact**: None. No `SAVE_VERSION` or `STATE_VERSION` changes, no profile schema updates, and no migrations required.

### Verification & test plan
- **Unit tests** (`test/sim/goldConversion.test.ts`, extending `describe('checkRunResult validation of converted', ...)`):
  - Accepts `converted: { [TROPHIES]: 6 }` on `'wipe'` when `extras['run.stash']` is `{ items: 4, value: 120, trophies: 6, rate: 10 }`.
  - Still accepts `converted: { [TROPHIES]: 0 }` on `'wipe'` without `extras['run.stash']`.
  - Rejects `converted: { [TROPHIES]: 1 }` on `'wipe'` when `extras['run.stash']` is absent, `null`, an array, malformed (e.g. `trophies: Number.NaN`, `trophies: -1`, `items: 0`, `rate: 0`), or has `trophies: 0`.
  - Rejects `converted: { [TROPHIES]: 7 }` when `extras['run.stash'].trophies` is `6`.
  - Rejects positive non-trophy keys (`renown`, `favor:deity.dawn`) on `'wipe'` even when a valid `extras['run.stash']` is present.
- **Integration test** (`test/sim/stash.test.ts`, in `describe('selling the stash at the end of a run', ...)`):
  - Wipe a run configured with `stash: STASH_SHARE` and sellable stash items worth `>= 20` value (e.g. `loaded()` with 4 draughts = 120 value → 6 Trophies), call `const result = runResult(state)`, pass it to `applyRunResult(newProfile(), result)`, and assert it succeeds without throwing, `checkProfile(after)` is `[]`, and `after.currencies.trophies` includes the 6 stash Trophies (plus `(atRisk.trophies ?? 0) - (lost.trophies ?? 0)`).
- **Gates**:
  - Run `npm run check` (typecheck, lint, full test suite).
  - **T0 sim compare is not needed**: per `docs/DIFFICULTY_PHILOSOPHY.md` §9, changes are confined to `src/meta/` and `test/` (`src/sim/` and `src/content/` are untouched), so simulation behavior and RNG are unchanged. Extended 200-seed runs remain on hold per `backlog/WORKFLOW.md`.

### Open decisions
1. **Should `converted.trophies` on a wipe be bounded above by `extras['run.stash'].trophies` (`<=`) or required to equal it (`===`)?**
   - **Option A (`<= stash.trophies`, upper bound — Recommended):** Allow `0 < converted.trophies <= stash.trophies` (with `converted.trophies === 0` always allowed). Matches the acceptance criterion ("bounded to `extras['run.stash'].trophies`"), mirrors how `checkRunResult` already validates `lost[key] <= atRisk[key]` as an upper-bound soundness guard rather than re-checking sim formulas, and avoids brittle failures in synthetic test fixtures.
   - **Option B (`=== stash.trophies`, exact equality when `converted.trophies > 0`):** Reject any positive `converted.trophies !== stash.trophies`. Catches a hypothetical sim bug that under-credits `stash.trophies`, at the cost of coupling `checkRunResult` more tightly than its existing `lost <= atRisk` check.
2. **How strictly should `checkRunResult` validate `extras['run.stash']`?**
   - **Option A (Minimal `trophies`-only check):** Check only that `extras['run.stash']` is a non-null object with a non-negative finite/integer `trophies` field when `converted.trophies > 0`. Too lax: accepts malformed records (e.g. `items: 0` or missing `rate`) that UI helpers (`stashSaleOf` in `src/ui/shell/runSummaryText.ts`) discard as malformed.
   - **Option B (Structural `StashSaleRecord` shape check, matching `stashSaleOf` — Recommended):** When validating stash-backed `converted.trophies > 0` on a wipe (and optionally whenever `extras['run.stash'] !== undefined` on a wipe), require `extras['run.stash']` to be a non-null, non-array plain object with integer `items > 0`, finite `value >= 0`, integer `trophies >= 0`, and finite `rate > 0` (matching `stashSaleOf` at `src/ui/shell/runSummaryText.ts:91-98`). Catches corrupt records without duplicating `sale.ts` math.
   - **Option C (Strict formula & outcome check):** Validate Option B plus enforce `outcome === 'wipe'` whenever `'run.stash'` is present and verify `trophies === itemValueToTrophies(Math.floor(value / 2), rate)`. Over-couples `src/meta/runResult.ts` to `sale.ts`'s halving formula (`checkRunResult` does not re-verify `run.gold` or `run.items` formulas either).

### Optional thematic ideas
- Displaying `extras['run.stash']` half-price sales in `RunSummary`, Run History (`RunRecord.stash`), and the Trophies formula tooltip is already tracked separately in [ETH-284](../ui-shell/ETH-284-run-summary-history-talents-and-stash.md) (`later`), so we avoid duplicating that UI/history work here.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Claimed by Antigravity for M5.4.1 Wave 3 (`ETH-272` and `ETH-273`) targeting integration branch `m541` at `3d3bd92`, on item branch `m541-eth-272` in `.claude/worktrees/m541-eth-272`. Drafted implementation spec awaiting Nate's approval before implementation.
- 2026-12-13: Nate approved the spec (`926a31c`): Q1=Option A (`converted.trophies <= stash.trophies` upper bound), Q2=Option B (structural `StashSaleRecord` shape check matching `stashSaleOf`). Nate agreed `run.stash` sales should appear in `RunSummary`; noted that this remains tracked separately in `ETH-284` and out of scope for `ETH-272`.
- 2026-12-13: Implemented `checkRunResult` stash-backed wipe Trophies validation in `src/meta/runResult.ts` and added unit + integration tests in `test/sim/goldConversion.test.ts` and `test/sim/stash.test.ts` (`c66b311`). Verified `tsc -b` and `eslint .` passed, and full Vitest suite (`npx vitest run --maxWorkers=2`) passed 267/267 files / 3,207/3,207 tests (default parallel `npm run check` hit transient 20s timeouts in `soak.test.ts`, `workerHost.test.ts`, and `runSummary.test.tsx` under Windows worker contention; focused runs of all 5 files passed). T0 sim compare skipped (`src/meta/` and `test/` only); 200-seed extended runs on hold. Opened [PR #245](https://github.com/nk3668/ethuathia/pull/245) targeting `m541`, status set to `pending-review`.
- 2026-12-13: Post-opening self-review of [PR #245](https://github.com/nk3668/ethuathia/pull/245) (`abd00aa` against `m541`): verified the published diff matches the approved spec (Q1=A, Q2=B), both acceptance criteria, and tested changes; checked PR comments and CI status (none posted). No actionable findings.
- 2026-12-13: Reviewed and authorized for merge into `m541` in [PR #245](https://github.com/nk3668/ethuathia/pull/245). Sequential `npm run check` passed cleanly (267/267 test files, 3,207/3,207 tests); T0 sim compare skipped (`src/meta/` and `test/` only); extended 200-seed runs deferred (on hold). `RunSummary` stash display remains tracked in `ETH-284`. Wave 3 partner: `ETH-273` ([PR #244](https://github.com/nk3668/ethuathia/pull/244)); next planned wave is Wave 4 (`ETH-278` and `ETH-276`).
