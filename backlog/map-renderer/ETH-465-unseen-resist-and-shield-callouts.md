---
id: ETH-465
title: Hide resist and shield callouts for events out of the party's sight
type: bug
status: done
priority: P3
milestone: M6.2
epic: map-renderer
size: S
depends_on: [ETH-345]
created: 2026-12-28
updated: 2027-01-01
---

## Summary
A `RESIST`, `IMMUNE` or shield callout can appear over a monster for something that happened before the party saw it.

## Why
In `src/ui/map/vfxExtract.ts`, the `statusResisted` and `shieldAbsorbed` cases don't check `ev.visible`. An event marked `visible: false` that arrives in the same batch as the sighting still gets its callout. ETH-345 fixed the same gap for `statusApplied`. Found by reading the code, not reproduced.

## Acceptance criteria
- [x] `statusResisted` and `shieldAbsorbed` events with `visible: false` show no callout.
- [x] Every other case in `vfxExtract.ts` whose event can carry `visible: false` is checked for the same gap.
- [x] Callouts for events in sight, and for party members, are unchanged.

## Notes
Tests go in `test/ui/mapVfx.test.ts`, beside the ones from ETH-345.

## Log
- 2026-12-28: Filed from ETH-345 (M6.1 wave 1).
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, the Gemini swarm (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claimed for M6.2 Swarm A (ETH-465, ETH-470, ETH-472, ETH-473); branch `eth-465`, worktree `C:\Users\NatePC\ethania\.claude\worktrees\eth-465`.
- 2026-12-30: Opened PR #505 (https://github.com/nk3668/ethuathia/pull/505) into `m62-swarm-a` (`pending-review`). Audited all 10 `visible?: false`-capable cases in `vfxExtract.ts`; fixed `statusResisted`, `shieldAbsorbed`, `damaged`, `healed`, `turnLost`, and `pulled` ray (keeping `livePos` update). Verified commit `e9e30d98`: red->green on `test/ui/mapVfx.test.ts` (15/15), `npm run check` (typecheck/lint clean, 490/496 test files + standalone default-timeout reruns of all 6 CPU-contention-timed-out files = 496/496 files, 6801/6801 tests pass).
- 2026-12-30: Closed (`done`) in PR #505 (https://github.com/nk3668/ethuathia/pull/505) on commit `e9e30d98`. Verifier confirmed scope and evidence clean with no findings (red->green `mapVfx.test.ts` 15/15; typecheck/lint PASS; 496/496 test files / 6801/6801 tests PASS; T0 N/A UI-only). Peer review comes with the M6.2 swarm A PR.
- 2027-01-01: Claude took over the swarm from Gemini (Nate). Reviewed by a fresh Claude agent at da70c81d: approved, no findings. Full check on 03d579d6: typecheck, lint, `validate:content` and 6,818 tests in 498 files.
- 2027-01-01: Codex [reviewed #513](https://github.com/nk3668/ethuathia/pull/513#issuecomment-8287693176) at f0249edc and found no blockers here, and the swarm PR is approved.
