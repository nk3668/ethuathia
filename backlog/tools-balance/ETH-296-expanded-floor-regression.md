---
id: ETH-296
title: Check auto-restart, map readability and performance on expanded floors
type: chore
status: ready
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
- [ ] Exercise both dungeons through a run summary, auto-restart on and off, Rematch and a manual descent. Check dungeon, valid contracts and charts, and ensure one settlement per run.
- [ ] Inspect a small window and the largest expanded floor in the browser. Verify map navigation, glyphs, party, gates, targeting, tooltips and visibility boundaries. Record console errors and evidence.
- [ ] Compare seeded baseline and expanded runs at normal and maximum speed. Record turn throughput, UI responsiveness, stuck reports and caps with sections sealed, skipped and visited. Check ascent and retreat.
- [ ] Include a mid-run reload smoke check. Record regressions and fixes before ETH-299. Keep the existing migration and test gates.
- [ ] Check the largest floor (the Hollow Court's 112 × 56 plus a section, up to 172 × 56 or 112 × 88) for readability and speed.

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
