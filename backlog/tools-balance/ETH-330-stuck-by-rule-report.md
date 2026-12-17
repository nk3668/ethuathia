---
id: ETH-330
title: Break the harness's stuck events down by rule, floor and stratum
type: feature
status: in-progress
priority: P2
milestone: M5.5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-17
---

## Summary
The headless report counts `stuck` events and lists the seeds that triggered them, but not which rule or action stalled or where. Add a summary (e.g. `npm run sim -- --stuck-by-rule`) that breaks stuck events down by the rule and action that fired, by floor and stratum, and in `--compare` mode shows the change per row.

## Why
Every stall item in M5.5 (ETH-319, ETH-320, ETH-322, ETH-323, ETH-324, ETH-328) was diagnosed with temporary prints added to the harness and then reverted (ETH-323 builder, 2026-12-16). ETH-166 has to judge the stuck mix of both dungeons, and stuck counts swing with run paths, so it needs the breakdown to tell a real loop from noise. Design: `docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [ ] A flag prints stuck events grouped by rule id and action (e.g. `act.leave_zone`, `act.flee`), by floor and by stratum, with the seeds behind each row.
- [ ] `--compare` shows base vs new per row.
- [ ] It counts only `stuck` events (not `zoneTolerated` or other notices); the flag is documented in `docs/DIFFICULTY_PHILOSOPHY.md` §9 and the harness help.
- [ ] A tools test covers the grouping; T0 identity (report-only change).

## Notes
- The `stuck` event already carries `rule`, `action`, `floor` and `pos`.
- Could also show futile-flee give-ups and ETH-323's chase give-ups as their own rows.
- Wanted before ETH-166.

## Log
- 2026-12-16: Created from the ETH-323 builder's off-story note (Nate: file it for M5.5).
- 2026-12-16: Placed in M5.5 Wave 9 lane C beside ETH-248 and ETH-294; ETH-166 depends on it (Nate). Peer-review priority: Low (harness-only).
- 2026-12-17: Started in Wave 9 (branch `eth-330-stuck-by-rule` from `m55-wave-9`) when ETH-294's lane freed. It merges ETH-329 in before building, since both edit the harness. ETH-248 handed over its "stuck events by floor size" column: include floor size (and floor type) as a breakdown.
