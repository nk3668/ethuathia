---
id: ETH-475
title: M6.2 closing summary - what was added, what was fixed and what changed in play
type: chore
status: done
priority: P3
milestone: M6.2
epic: none
size: S
depends_on: [ETH-461, ETH-462, ETH-463, ETH-465, ETH-466, ETH-467, ETH-468, ETH-469, ETH-472, ETH-473]
created: 2026-12-30
updated: 2027-01-01
---

## Summary
Close M6.2 with a short written summary of what was added and fixed, what players will notice and how runs changed.

## Why
Nate chose a written summary over a slide deck or a balance pass (2026-12-30).

## Acceptance criteria
- [x] The new legendaries, bounty objectives and cursed items are listed, with how a player meets each and what it changes in a run
- [x] The fixes are listed, with what a player will notice kept apart from tooling and records
- [x] Stuck events, deaths and depth before and after, in both dungeons, with the same party, settings and seeds, at 20 seeds at most
- [x] It says what was left out, waived or moved
- [x] Nate has read it, and M6.2 is closed in the backlog

## Notes
- **Baseline:** the commit `m62` was cut from on `main`. M6.2 reaches `main` only after this item, so compare `m62` with that.
- Follow [the M6.1 summary](M6.1-SUMMARY.md): its setups and settings can be reused.
- After it, `m62` goes to `main` in one PR, with the milestone checks in [Who checks what](WORKFLOW.md#who-checks-what) and Nate's go-ahead.
- It changes no code and tunes nothing.
- Peer review: Low (docs only).

## Log
- 2026-12-30: Created while planning M6.2, as wave 3, Claude's lane (Nate).
- 2027-01-01: ETH-470 no longer belongs to M6.2 (Nate), so this item doesn't wait for it. List it under what was moved.
- 2027-01-01: Claude claimed it in M6.2 wave 3, the last wave (branch m62-wave-3, cut from m62 at c618464a). It is the only item, so it is built on the wave branch. Nate waived the wave's peer review and will read the summary. Approving it is also the go-ahead to merge m62 into main once the milestone checks are clean.
- 2027-01-01: Wrote [the summary](M6.2-SUMMARY.md). Eight before/after comparisons on seeds 1 to 20, cdba23ca against c618464a, checked against the JSON reports, plus a count of the new finds over the same seeds. Typecheck, lint and content validation pass on c618464a. Browser check on the same code: a full solo run, a staged party of four Tanks to floor 5, Quitting Time, Borrowed Hour with its tooltip, and the new bounty notices, with no console errors. Filed ETH-481 and recorded an ordinary-run case of ETH-480. Waiting for Nate to read it.
- 2027-01-01: All 6,982 tests in 504 files pass on the m62 code. An earlier run beside a simulation had two 20-second timeouts. Opened [#516](https://github.com/nk3668/ethuathia/pull/516) into m62.
- 2027-01-01: Nate approved the summary. Closed M6.2 in the backlog, in [#516](https://github.com/nk3668/ethuathia/pull/516). `m62` goes to `main` next.
