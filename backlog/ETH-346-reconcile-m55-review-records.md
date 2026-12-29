---
id: ETH-346
title: Reconcile M5.5 completion records across epics and the wave plan
type: chore
status: ready
priority: P3
milestone: M6.1
epic: none
size: S
depends_on: []
assignee: antigravity
created: 2026-12-17
updated: 2026-12-28
---

## Summary
Restore missing epic links and checkboxes for completed M5.5 work and remove conflicting instructions about which waves are still open.

## Why
An audit of the 27 done M5.5 rows at `b9199e5` found nine absent from their epics and eight unchecked. The older peer-review table also puts ETH-321 in Wave 11 although it merged in Wave 8. These discrepancies make finished work look available.

## Acceptance criteria
- [ ] Match every done M5.5 item to one checked epic link and its index status. Verify epic milestone lists against the actual items.
- [ ] Align the active wave and peer-review summaries with the merged record, retaining dates, waivers and unclaimed work in Waves 11–13.
- [ ] Check closure logs and design-page synchronization notes, including ETH-139’s outstanding artifact update. Record anything requiring the original publisher separately.

## Notes
Missing at review time were ETH-315, 319, 320, 321, 322, 323, 328, 329 and 330. Unchecked were ETH-137, 140, 249, 250, 251, 252, 295 and 313. Keep historical item IDs, paths and statuses. No feature implementation or external publication is part of the audit.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](M5.5-REVIEW.md) at `b9199e5` from [#259](https://github.com/nk3668/ethuathia/pull/259), [#264](https://github.com/nk3668/ethuathia/pull/264), [#268](https://github.com/nk3668/ethuathia/pull/268), [#271](https://github.com/nk3668/ethuathia/pull/271), [#275](https://github.com/nk3668/ethuathia/pull/275), [#278](https://github.com/nk3668/ethuathia/pull/278), [#281](https://github.com/nk3668/ethuathia/pull/281), [#286](https://github.com/nk3668/ethuathia/pull/286), [#291](https://github.com/nk3668/ethuathia/pull/291), [#294](https://github.com/nk3668/ethuathia/pull/294).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
