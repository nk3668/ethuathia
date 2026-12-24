---
id: ETH-296
title: Check auto-restart, map readability and performance on expanded floors
type: chore
status: done
priority: P2
milestone: M5.6
epic: tools-balance
size: M
depends_on: [ETH-304, ETH-305, ETH-306, ETH-307, ETH-308, ETH-311, ETH-312]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Check auto-restart, map readability and performance on expanded floors.

## Why
Protect everyday play as floors and runs grow. Reuse ETH-248 measurements and add end-to-end coverage.

## Acceptance criteria
- [x] Exercise both dungeons through a run summary, auto-restart on and off, Rematch and a manual descent. Check dungeon, valid contracts and charts, and ensure one settlement per run.
- [x] Inspect a small window and the largest expanded floor in the browser. Verify map navigation, glyphs, party, gates, targeting, tooltips and visibility boundaries. Record console errors and evidence.
- [x] Compare seeded baseline and expanded runs at normal and maximum speed. Record turn throughput, UI responsiveness, stuck reports and caps with sections sealed, skipped and visited. Check ascent and retreat.
- [x] Include a mid-run reload smoke check. Record regressions and fixes before ETH-299. Keep the existing migration and test gates.
- [x] Check the largest floor (the Hollow Court's 112 × 56 plus a section, up to 172 × 56 or 112 × 88) for readability and speed.

## Spec (approved by Nate, 2026-12-24)
- **Split (Nate, 2026-12-24):** the live rates moved to ETH-406. This item is the testing pass. The two don't wait for each other.
- **Forced placement:** checks here build every section type (`bonusSections: 'all'`), so they cover the most expanded floors whatever the live rates are.
- **Tests added:** an end-to-end pass through the real stores for both dungeons: run to summary, one settlement per run, auto-restart off (waits) and on (starts once), Rematch (same seed, charts owned now) and a manual descent, plus a mid-run reload in an opened section.
- **Browser check:** a small window and the largest floors (Hollow Court with a section to the right, 172 x 56, and below, 112 x 88). Map navigation, glyphs, party, gates, targeting, tooltips and what is hidden. Console errors and screenshots are recorded.
- **Speed:** turn throughput with sections sealed, skipped and visited against none, at normal and maximum speed, with stuck reports and step caps, at most 20 seeds.
- **Fixes:** small ones land here with a test. Anything larger is brought to Nate as a new item.
- **Results** go in this Log for ETH-299.
- **Peer review:** Medium; High if a fix touches the sim.

## Notes
Coordinate with the M5.6 capstone (ETH-299). Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 with the bonus sections (M5.5 split). Depends on the section items; ETH-248, ETH-294 and ETH-295 are done by then through ETH-166.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 18. Exploration preferences left with ETH-298 (M5.7). Waits for ETH-311 and ETH-312 too; drop those two if Nate moves them out of M5.6.
- 2026-12-24: Split with Nate: the live rates are ETH-406.
- 2026-12-24: Spec approved by Nate. Wave 18, on `m56-wave-18`. Nate lets item PRs merge into the wave branch after Claude's checks and a fresh-context Claude review, which waives outside peer review for them. `main` still waits for Nate.
- 2026-12-24: Done in [#393](https://github.com/nk3668/ethuathia/pull/393). Tests: `test/ui/expandedRuns.test.tsx` (settlement, auto-restart, reload, Rematch and manual descent in both dungeons) and `test/sim/sectionReload.test.ts`. No code under `src/` changed. Results for ETH-299, from 20 seeds with a progressed party of 4 (`--jobs 4`, on a busy machine, so times are rough). Turns/s, stuck events and caps with sections off, sealed, visited, and skipped (Delve stance): Old Delve 3041, 2893, 2552, 2387 turns/s; 13, 19, 9, 19 stuck events; no caps. Underfold 2097, 2563, 2144, 1742 turns/s; 13, 2174, 29, 39 stuck events; 1 cap, in sealed (seed 2, below). Old Delve lost nobody on the way back up in those four; no Underfold run got the relic, so its ascent is unmeasured. Largest floors: a turn takes about 6 ms in the browser (p95 up to 12) and a frame about 0.5 ms to draw at 172x56 and 0.3 ms at 112x88. A normal Old Delve run at Max speed did about 616 turns/s with frames mostly 6 ms apart (p95 36). In the browser, glyphs, party, gate, tooltips, targeting and what is hidden were right on the joined floors, with no console errors; Whole floor shows the shape of a 172x56 floor, but its glyphs are too small to read. Reload: the game has no mid-run load, so reloading drops the run and settles nothing. Problems found, none caused by Wave 18, brought to Nate: an endless loop (Underfold seed 2, `--bonus-sections all`, same hash on `main`: a lone survivor steps between a pickup and the stairs until the cap; Retreat gets them out); a hunt before the Trial Hall's challenge that chases a retreating foe (Old Delve seed 11, costs about 100 turns, recovers); the Stance menu overlapping Retreat at 1024 and 768 px wide; and the targeting banner covering the target near the top of a map.
