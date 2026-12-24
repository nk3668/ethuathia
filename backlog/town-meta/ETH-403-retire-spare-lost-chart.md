---
id: ETH-403
title: Remove the spare Lost Chart rule, which no mini-boss uses any more
type: chore
status: idea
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
- [ ] `SPARE_CHART` and its branches in `src/content/strata.ts`, `src/sim/run/fragments.ts` and `src/meta/lostChartHint.ts` are gone, with their tests.
- [ ] A mini-boss whose own chart is already owned still pays Fragments, and the cap of two charts a run still holds.
- [ ] Docs, Codex text and the bonus sections design page no longer mention spares.
- [ ] T0 over 20 seeds on the Underfold matches the base.

## Notes
- Check whether "its own chart was already found this run" can still happen once spares are gone.

## Log
- 2026-12-24: Filed at Nate's request while starting Wave 17, planned for M5.6 Wave 18.
