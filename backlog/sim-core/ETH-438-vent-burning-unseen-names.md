---
id: ETH-438
title: "Check that a vent does not name a monster the party cannot see"
type: bug
status: done
priority: P3
milestone: M6.1
epic: sim-core
size: S
depends_on: []
assignee: antigravity
created: 2026-12-26
updated: 2026-12-29
---

## Summary
`scorchOnVent` hides its own log line for an unseen monster, but applies Burning without the `unseen` flag, so the status line may name the monster.

## Why
The log should not give away what the party has not seen.

## Acceptance criteria
- [x] A test shows whether an unseen monster set alight by a vent is named in the log.
- [x] If it is, the Burning lines are hidden as the spore bed's Drowsy lines are.

## Notes
- From reading the code only; not reproduced.
- `src/sim/vents.ts` against `drowseOnBed` in `src/sim/sporeBeds.ts`, which passes the flag.
- Peer review: Medium (hidden state).
- The Codex has the same question: without the flag, a vent burning an unseen monster also unlocks Burning there. `STATS_DISCOVERIES` (`src/sim/stats/index.ts`) skips harmful statuses marked `visible: false`.
- A helpful status on an unseen monster still unlocks its Codex entry. That is older behavior, left alone in #437; decide here whether to hide it too.

## Log
- 2026-12-26: Found while building ETH-325.
- 2026-12-26: Codex discoveries added to the notes after the review of PR #437.
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate. Built together with ETH-391, in one PR: once status lines name monsters, this could become a real leak.
- 2026-12-29: Done in PR [#471](https://github.com/nk3668/ethuathia/pull/471) (code commit `253c080a`, bundled with ETH-391; no `STATE_VERSION` bump). Peer review owed (High: hidden state and event/log naming for unseen monsters). Pre-fix `fireVents.test.ts` confirmed `ventScorched` carried `actorDef: "monster.gloam_rat"` and `scorchOnVent` omitted `unseen`. Fixed `src/sim/vents.ts` to omit `actorDef`/`names` when unseen and pass `!seen` to `applyStatus`, and treated uninflicted `status.burning` (`by === undefined`, vent-only) like `status.hobbled`/`status.drowsy` in `tickStatuses` (`statusExpired`) and `fireTrigger` (`damaged`/`shieldAbsorbed`) so unseen vent burns stay quiet and skip Codex discovery until `statusSighted`. Verification: targeted 7/7 files (113/113 tests) + `typecheck`/`lint`/`build` green on `253c080a`; full `npm run check` on `8fa3f521` passed 474/487 files (6,632/6,647 tests), with 4 existing test expectation updates fixed on `253c080a` and 8 concurrent-load timeouts deferred to the quiet halfway check on `m61-swarm-b`. T0 20-seed compare: 0 metric delta, 6/20 hash diffs (`3, 4, 6, 12, 17, 20`) consistent with `track.codex` gating (not isolated field-by-field). Manual browser check not run in headless CLI. Side finds (left untouched): `moved`/`waited` remain `quiet: true` without `actorDef`/`names`; unseen vent-burn deaths still emit `died` without `visible: false`.
- 2026-12-29: Codex reviewed #471 in the Swarm B review (#480). The vent-specific visibility checks passed review. The related status tick fix is tracked under ETH-391. Recorded in [#481](https://github.com/nk3668/ethuathia/pull/481).
