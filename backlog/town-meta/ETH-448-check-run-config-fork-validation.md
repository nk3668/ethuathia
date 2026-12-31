---
id: ETH-448
title: Validate fork config fields in checkRunConfig and gate undiscovered route choices
type: bug
status: done
priority: P2
milestone: M6.1
epic: town-meta
size: S
depends_on: [ETH-298, ETH-417]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-30
---

## Summary
Call `forkConfigProblems(...)` inside `checkRunConfig` so it matches `createRun`, and make `ROUTE_CHOICE.apply` ignore undiscovered `route.*` preferences from imported or edited saves.

## Why
`checkRunConfig` in `src/meta/prepare/build.ts` documents that it returns problems for any config `createRun` cannot start, yet it never validates `forks`, `routePreference`, `forkRouteTypes`, or `forkScouting`. Reproduced: `checkRunConfig` returns `[]` on a config that immediately throws `RangeError` in `createRun`, causing late worker-thread crashes on invalid `--forks` in the headless harness. Separately, `ROUTE_CHOICE.apply` (`src/meta/prepare/route.ts:31-37`) passes through undiscovered `route.*` preferences even though `RoutePicker` hides them.

## Acceptance criteria
- [x] Call `forkConfigProblems(configDungeon(config), config.forks, config.routePreference, config.forkRouteTypes, config.forkScouting)` inside `checkRunConfig` (`src/meta/prepare/build.ts`).
- [x] In `ROUTE_CHOICE.apply` (`src/meta/prepare/route.ts:31-37`), fall back to `'stance'` when a saved/imported `route.*` preference is not yet discovered in `profile.codex.entries`, matching `RoutePicker`.
- [x] Add unit tests for `checkRunConfig` rejecting invalid `forks`, `routePreference`, `forkRouteTypes`, and `forkScouting`, and for `ROUTE_CHOICE.apply` with an undiscovered route type.

## Notes
Note `checkRunConfig` was touched in M6 waves 2–5 (adding `bountyConfigProblems` and `configTrapLedger`); preserve those checks.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #400, #403, #408, #412).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Implemented `forkConfigProblems(configDungeon(config), ...)` in `checkRunConfig` (`src/meta/prepare/build.ts`, preserving `bountyConfigProblems`, `configTrapLedger`, and catching unknown `dungeonId` without duplicating errors) and gated undiscovered `route.*` preferences in `ROUTE_CHOICE.apply` (`src/meta/prepare/route.ts`). Added unit tests in `test/meta/prepare.test.ts` and `test/meta/routePreference.test.ts`. Updated two existing tests in `test/meta/routePreference.test.ts` to seed `codex.entries` with `route.laden`/`route.quiet` because AC 2 now rejects undiscovered `route.*` preferences; flagging **High** peer-review priority accordingly (`WORKFLOW.md` §Peer-review priority: updates expected values of existing tests / hidden-state codex gating). No `src/sim/` changes. PR [#458](https://github.com/nk3668/ethuathia/pull/458).
- 2026-12-29: **PR #458** (High: updated 2 test expectations + hidden-state codex gating; independent peer review waived by Nate, 2026-12-29). Builder verification on `abe94cf289c1a0d5aaefe9fb7851c8f27453b5d0`: `npm run check` typecheck + lint PASS, vitest 472/482 + 10/10 rerun (`--maxWorkers=2`, 161/161) = 482/482 files (6544/6544 tests); sim/T0 skipped (`src/sim/` untouched). Fresh `reviewer` diff review at `abe94cf2`: **clean, no blockers**. Merged to `m61-swarm-a`.
- 2026-12-29: Follow-up to the [#464 review](https://github.com/nk3668/ethuathia/pull/464#issuecomment-8189998309) in [#465](https://github.com/nk3668/ethuathia/pull/465) against `m61`. Prepare now checks Follow the stance when an imported route type is undiscovered. The picker and config agreed across all 256 combinations of discovery and preference. Codex verified `46d1acc4` in Edge and with `npm run check` (6,636 tests passed). Scope and evidence checked. Peer review of the follow-up is pending.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#465](https://github.com/nk3668/ethuathia/pull/465)).
