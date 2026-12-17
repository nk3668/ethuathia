---
id: ETH-294
title: Add dungeon-exclusive unique gear, gated by drop depth
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: combat-items
size: M
depends_on: [ETH-230, ETH-253]
created: 2026-12-14
updated: 2026-12-17
---

## Summary
Give each dungeon its own small set of unique weapons and equipment that never drop in the other dungeon. In the Underfold, the deeper pools are also gated by the depth of the floor where the drop happens.

## Why
Nate (2026-12-14): unique weapons and equipment should exist that don't show up in every dungeon. Which dungeon you pick should change what you can find, and deeper expeditions should hold discoveries that shallow trips can't.

## Acceptance criteria
- [ ] Choose a small exclusive set per dungeon (uniques, built on the M5 artifact system where possible). Document each dungeon's pool, and which Underfold floor depths unlock each deeper pool.
- [ ] Use the floor where the drop occurs, including on ascent. A high-Danger surge on a shallow floor cannot bypass a depth requirement. Neither dungeon ever rolls the other's exclusives, and a future third dungeon gets its own pool.
- [ ] Test fixed seeds immediately below and at each threshold, including elite and mini-boss drops (and the Treasure Vault, ETH-304, in M5.6). Verify reachability and preserve identification secrecy.
- [ ] Show discovered sources in the Codex without revealing hidden depth. Include the new gear in ETH-166.

## Notes
Coordinate with the M5.5 capstone (ETH-166). Details remain open for spec review.

Gear doesn't carry over between runs (`CLAUDE.md` §3), so for now an exclusive's value is in-run power, sale value and the Codex. Design them with heirlooms (M7) in mind: an exclusive is a natural heirloom, and that's when they'll matter most.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: broadened to per-dungeon exclusive uniques (Nate wants gear that doesn't appear in every dungeon). Stays in M5.5; dependencies reviewed, unchanged.
- 2026-12-15: Replanned to M5.5 Wave 7 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 9, was Wave 7 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 9 (branch `eth-294-exclusive-gear` from `m55-wave-9`), idea to in-progress; the spec settles the open details. Nate: the content choices (names, pool sizes, depth thresholds) go to him as spec questions, and the approved pools are recorded on `docs/design/m55-deep.html`.
