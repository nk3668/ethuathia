---
id: ETH-352
title: Speed up headless sim gate cohorts and deep-floor simulation
type: chore
status: idea
priority: P2
milestone: M5.6
epic: tools-balance
size: M
assignee: unassigned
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
- [ ] Profile a representative Underfold 4-member run (`e16fb50` or current `main`) and document the top CPU sinks in the item Log.
- [ ] Ship targeted sim and/or harness optimizations achieving a substantial measured wall-time speedup (target **≥3× faster** on a 20-seed Underfold `uf_ready` benchmark with `--jobs 10`).
- [ ] Strict **T0 identity:** `0` state-hash diffs via `npm run sim -- --compare` on both Old Delve (fresh solo and mixed-4) and Underfold (20 seeds each).
- [ ] `npm run check` and `npm run validate:content` pass cleanly.

## Log
- 2026-12-21: Filed during the ETH-166 Underfold 100-seed CLI gate (`e16fb50`, where `uf_ready` 100s took 1,753 s on 10 jobs) per Nate's request, aligned to M6.1.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Benchmark cut from 20–40 seeds to 20 under Nate's new limit: no run over 20 seeds before the milestone's balancing item.
