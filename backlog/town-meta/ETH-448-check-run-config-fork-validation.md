---
id: ETH-448
title: Validate fork config fields in checkRunConfig and gate undiscovered route choices
type: bug
status: ready
priority: P2
milestone: M6.1
epic: town-meta
size: S
depends_on: [ETH-298, ETH-417]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Call `forkConfigProblems(...)` inside `checkRunConfig` so it matches `createRun`, and make `ROUTE_CHOICE.apply` ignore undiscovered `route.*` preferences from imported or edited saves.

## Why
`checkRunConfig` in `src/meta/prepare/build.ts` documents that it returns problems for any config `createRun` cannot start, yet it never validates `forks`, `routePreference`, `forkRouteTypes`, or `forkScouting`. Reproduced: `checkRunConfig` returns `[]` on a config that immediately throws `RangeError` in `createRun`, causing late worker-thread crashes on invalid `--forks` in the headless harness. Separately, `ROUTE_CHOICE.apply` (`src/meta/prepare/route.ts:31-37`) passes through undiscovered `route.*` preferences even though `RoutePicker` hides them.

## Acceptance criteria
- [ ] Call `forkConfigProblems(configDungeon(config), config.forks, config.routePreference, config.forkRouteTypes, config.forkScouting)` inside `checkRunConfig` (`src/meta/prepare/build.ts`).
- [ ] In `ROUTE_CHOICE.apply` (`src/meta/prepare/route.ts:31-37`), fall back to `'stance'` when a saved/imported `route.*` preference is not yet discovered in `profile.codex.entries`, matching `RoutePicker`.
- [ ] Add unit tests for `checkRunConfig` rejecting invalid `forks`, `routePreference`, `forkRouteTypes`, and `forkScouting`, and for `ROUTE_CHOICE.apply` with an undiscovered route type.

## Notes
Note `checkRunConfig` was touched in M6 waves 2–5 (adding `bountyConfigProblems` and `configTrapLedger`); preserve those checks.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #400, #403, #408, #412).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
