---
id: ETH-403
title: Remove the spare Lost Chart rule, which no mini-boss uses any more
type: chore
status: done
priority: P3
milestone: M5.6
epic: town-meta
size: S
depends_on: [ETH-311, ETH-312]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
With ETH-311 and ETH-312 in, every Underfold stratum's mini-boss carries a Lost Chart of its own. Nothing drops a spare, so the code and text for spares can go.

## Why
Spares were a stand-in until the last two section types shipped (ETH-292, ETH-300). Unused rules mislead later work.

## Acceptance criteria
- [x] `SPARE_CHART` and its branches in `src/content/strata.ts`, `src/sim/run/fragments.ts` and `src/meta/lostChartHint.ts` are gone, with their tests.
- [x] A mini-boss whose own chart is already owned still pays Fragments, and the cap of two charts a run still holds.
- [x] Docs, Codex text and the bonus sections design page no longer mention spares.
- [x] T0 over 20 seeds on the Underfold matches the base.

## Spec (approved by Nate, 2026-12-24)
- **Removed:** `SPARE_CHART`, the `'spare'` value of `StratumDef.lostChart`, the spare branches in `settleWarden` and `lostChartCarrier`, and their tests. `lostChart` is a `chart.*` id or absent.
- **What a mini-boss pays, unchanged:** its chart already owned pays 2 Fragments; else, with two charts found this run, nothing; else a 50% chance of its chart.
- **Older saves:** a run saved before Wave 17 may already have found a mini-boss's own chart as a spare. That one check stays, with a comment: a chart already found this run pays Fragments, so it can't be found twice.
- **Random draws:** the `lost-chart/<stratum>` stream makes the same draw as before.
- **Text:** ARCHITECTURE, the bonus sections design page and any Codex text stop mentioning spares. If the page changes, its published artifact is updated by the orchestrator.
- **Save impact:** no version bump.
- **Checks:** T0 over 20 seeds in both dungeons, default sections: 0 hash differences.
- **Peer review:** High (currency), small diff.

## Notes
- Check whether "its own chart was already found this run" can still happen once spares are gone.

## Log
- 2026-12-24: Filed at Nate's request while starting Wave 17, planned for M5.6 Wave 18.
- 2026-12-24: Spec approved by Nate. Wave 18, on `m56-wave-18`. Nate lets item PRs merge into the wave branch after Claude's checks and a fresh-context Claude review, which waives outside peer review for them. `main` still waits for Nate.
- 2026-12-24: Done in [#389](https://github.com/nk3668/ethuathia/pull/389). 5,045 tests pass. T0 over 20 seeds matches `m56-wave-18` on the Old Delve, the Underfold, and the Underfold with a progressed party of 4. A mini-boss's own chart can already be found only in a run saved before Wave 17; one check covers that. The design page never mentioned spares. A fresh-context Claude review of e4d4a230 found four nits; three were fixed in c1ab2dbc, and the fourth was already covered by the comment at the check.
