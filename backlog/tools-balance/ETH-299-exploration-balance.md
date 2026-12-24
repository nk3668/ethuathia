---
id: ETH-299
title: Balance pass for bonus sections, Chart Fragments and return-trip balance
type: chore
status: idea
priority: P2
milestone: later
epic: tools-balance
size: M
depends_on: [ETH-190, ETH-296, ETH-406, ETH-300, ETH-301, ETH-344, ETH-352, ETH-353, ETH-356, ETH-357, ETH-358, ETH-361, ETH-407]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
The M5.6 balance capstone: bonus sections and their rewards, Chart Fragment pacing, exploration and the trip home, in both dungeons.

## Why
Make sure each section has a reason to exist and that unattended parties can finish runs.

## Acceptance criteria
- [ ] Compare runs with sections sealed, skipped and visited against the M5.5 baseline with matched seeds. Report objective success, detour time, survival and return-trip losses.
- [ ] Check both dungeons for unreachable goals, stalls, and sections that are never or always worth entering. Tune and record the results.
- [ ] Verify the live bonus-section rates set in ETH-406 and how often a one-chart player finds a usable entrance. Follow the current seed limits.
- [ ] Check each section's risk against its reward (deaths inside, detour turns, what it pays), Chart Fragment pacing to the first chart, and the Trial Hall's Mastery bonus against `CLAUDE.md` §4 pacing.
- [ ] Check what the Cartographer's loot-quality node (ETH-190) adds to party strength in both dungeons.

## Notes
See the M5.6 plan in [the index](../INDEX.md). Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: became the M5.6 capstone, covering the bonus sections and Chart Fragments moved from M5.5.
- 2026-12-21: depends_on gains ETH-344, 352, 353, 356, 357 and 358, moved in from M6.1: they change gear, the return surge, the Runeward or how runs are measured.
- 2026-12-22: ETH-360 left M5.6 (Nate), so this capstone doesn't wait for a 200-seed run. It follows the seed limit in force when it starts.
- 2026-12-22: M5.6 replan with Nate: route forks moved to M5.7, so their criteria and the ETH-297 and ETH-298 dependencies went to ETH-378. Planned for Wave 19, the last of M5.6.
- 2026-12-22: ETH-190 moved into M5.6 (Nate), so its loot bonus is balanced here.
- 2026-12-24: depends_on gains ETH-406 (live section rates), split from ETH-296.
- 2026-12-24: depends_on gains ETH-407 (Nate): a run that never ends would skew the numbers.
- 2026-12-24: Nate closed M5.6 without this capstone and is not worried about its balance now. Moved to `later`; its checks have not been run.
