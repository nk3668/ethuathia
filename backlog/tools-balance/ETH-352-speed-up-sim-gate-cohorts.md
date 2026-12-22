---
id: ETH-352
title: Speed up headless sim gate cohorts and deep-floor simulation
type: chore
status: done
priority: P2
milestone: M5.6
epic: tools-balance
size: M
assignee: claude
depends_on: [ETH-152, ETH-329, ETH-337]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
Profile and speed up the headless balance harness (`npm run sim`) and deep-floor simulation steps so 100-seed Underfold gates and 200-seed T3 acceptance suites run in minutes instead of over an hour, with zero simulation state-hash changes.

## Why
During the ETH-166 Underfold pass (`e16fb50`), a single 100-seed `uf_ready` cohort (`--jobs 10`) took **1,753 s (~29.2 min, ~175 s/run/job)** across ~14,116 mean turns/run on 100×50–112×56 floors. A full 6-cohort Underfold gate takes over an hour, making iteration slow and keeping 200-seed T3 acceptance sweeps on hold.

## Investigation & candidate levers
- **CPU profile of deep Underfold `step()`:** goal-map / Dijkstra rebuilds on 5,000–6,272 tile maps, FOV/LOS checks, repeated `statValue` / bundle scans, AI item-scoring loops on loot-dense floors, `visibleEnemies` / threat scans, and event allocation.
- **Harness / worker overhead:** pre-bundling the worker entrypoint once instead of `tsx` startup per worker, sharing one worker pool across `--party-sweep` / multi-cohort runs, skipping unused UI/log formatting in headless mode, and optional resumable/cached seed results.
- **Interaction with [ETH-337](../adventurer-ai/ETH-337-underfold-party-pickup-stalls.md):** eliminating pickup/drop thrashing on vast floors will also cut wasted turns.

## Acceptance criteria
- [x] Profile a representative Underfold 4-member run (`e16fb50` or current `main`) and document the top CPU sinks in the item Log.
- [x] Ship targeted sim and/or harness optimizations achieving a substantial measured wall-time speedup (target **≥3× faster** on a 20-seed Underfold `uf_ready` benchmark with `--jobs 10`).
- [x] Strict **T0 identity:** `0` state-hash diffs via `npm run sim -- --compare` on both Old Delve (fresh solo and mixed-4) and Underfold (20 seeds each).
- [x] `npm run check` and `npm run validate:content` pass cleanly.

## Spec (approved by Nate, 2026-12-21)
**Profile.** `main` at `700e6880`, `uf_ready` seed 3, one full run: 166.5 s, 16,805 steps, victory, hash `0f2ab41e3545c3`. Shares are inclusive and overlap.

| Cost | Share | Cause |
|---|---|---|
| Stat lookups (`forEachBundle`) | 60% | Every `statValue` rebuilds all talent, gear, training and good-fit bundles |
| - worn gear | 31% | Includes training (16.5%), whose labels and family are rebuilt each time |
| - talents | 19% | `Object.entries` over every ally's talents on each lookup |
| Harness `snapshot()` every step | 17% | Builds tooltip data; the harness reads only a few fields |
| Goal maps (`relax`) | 9% | Binary heap over the whole floor |
| Field of view | about 9% | Includes a sight stat lookup |
| tsx `__name` wrappers | about 5% | Harness only: `keepNames` on inner functions |

**Steps**, each its own commit with identical hashes:
1. **Harness view** (`tools/headless/runner.ts`, `tacticsMetrics.ts`): a small read-only view replaces the per-step snapshot. Full snapshots only at the start, at the end and for `--stuck-by-rule`. `Snapshot` doesn't change.
2. **Talents** (`src/sim/stats/talents.ts`): compile each talents object once, in a `WeakMap` keyed by the object.
3. **Worn gear** (`src/sim/items/equipment.ts`, `training.ts`): cache training by class, race and family, and `gearBundleParts` per item for the worn case only. An entry is reused only if every property field, the wearer's class and race, and the two scaling attribute values are unchanged.
4. **Good fit** (`src/sim/stats/fit.ts`): cache by class and picks, comparing the pick values.
5. **Pre-bundled worker** (`tools/parallel.ts`, `parallel-worker.mjs`): bundle the harness once per command with Vite, without `keepNames`, into a temp folder removed afterwards. `--jobs 1` keeps using tsx.
6. **Only if still under 3x**, after a new profile: a bucket queue in `relax`, then a cheaper `fieldOfView`, then the scans in `hostilesOnFloor` and `scheduledActors`.

**Rules.** Bundle order and repeated per-rank adds stay exactly as they are (floating-point sums depend on order). Caches live outside `RunState`, so saves, hashes and `STATE_VERSION` don't change. Final stat values are not cached. If 3x can't be reached safely, report the measured figure to Nate.

**Tests.** Cached and fresh `getStat` parts match through a seeded run and after equip, enchant, identify, level-up, tactics swap, ally death and revival; a cloned state gives the same values; the harness view matches the full snapshot; bundled workers match `--jobs 1`.

**Peer review:** High (shared stat engine).

## Log
- 2026-12-21: Filed during the ETH-166 Underfold 100-seed CLI gate (`e16fb50`, where `uf_ready` 100s took 1,753 s on 10 jobs) per Nate's request, aligned to M6.1.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Benchmark cut from 20–40 seeds to 20 under Nate's new limit: no run over 20 seeds before the milestone's balancing item.
- 2026-12-21: Started as the only item of M5.6 Wave 3 on `eth-352-faster-sims`, from `m56-wave-3`. Nate approved the spec.
- 2026-12-21: Built steps 1 to 6 on `eth-352-faster-sims`. Step 6 stopped after goal maps and field of view, since the target was met; the `hostilesOnFloor` and `scheduledActors` scans are unchanged. Benchmark, 20 `uf_ready` seeds, `--jobs 10`, run alone on the same machine:

  | Revision | Wall time | Speedup |
  |---|---|---|
  | `700e6880` (before) | 515 s | 1x |
  | `bf5d3b24` (steps 1 to 5) | 196 s | 2.63x |
  | `f639424c` (plus goal maps and field of view) | 152 s | 3.39x |

  After steps 1 to 5, a profile of the same seed 3 run showed `relax` at 24%, `fieldOfView` at 11% and stat lookups at 22% (from 60%).
- 2026-12-21: Verified. T0 identity, 20 seeds each on Old Delve solo, Old Delve party of four and Underfold `uf_ready`: every hash and every reported field matches `700e6880`, checked with `--baseline` against reports saved from that revision (the same comparison as `--compare`). Full suite: 3,927 tests pass, with typecheck, lint and content validation clean. `--legacy-casters` gives the same results on one job and two. In the dev build, stat tooltips, tactics swaps and an auto-equip all updated the stats at once.
- 2026-12-21: PR [#316](https://github.com/nk3668/ethuathia/pull/316) into `m56-wave-3`. Self-review of the published diff at `745244d5` found no issues. A second search confirmed that nothing in `src/sim` or `src/meta` changes a talents object or a nested item property value in place, and that worn bundles read only what `wornBundleParts` checks. Peer review: High.
- 2026-12-21: Done. Nate authorized merging #316 without a peer review, and then Wave 3 into `main` after a check of the wave branch.
