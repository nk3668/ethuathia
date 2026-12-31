---
id: ETH-391
title: Name monsters in the status lines of the log
type: bug
status: done
priority: P2
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
assignee: antigravity
created: 2026-12-23
updated: 2026-12-30
---

## Summary
When a monster gains, refreshes, or loses a status (or opens a door), the log shows its number instead of its name, such as `"#225 is Stunned (1 turn)."` or `"#168 is Bleeding again, stacking (3 turns)."`

## Why
Every log line should say who it is about (`CLAUDE.md` §1). The player has no way to look up a number.

## Acceptance criteria
- [x] No log line shows `#id` for a monster: statuses taking hold, refreshing and ending, a monster opening a door (`"#74 opens a door."`), and any other line that uses `nameOf` for an actor that may be a monster.
- [x] Monsters are named as combat lines name them, including uniques, altered monsters, and variant names, and nothing hidden is given away.
- [x] Lines about party members read as before.
- [x] A test words every event type with a `nameOf` that knows only the party, and fails on `#id` (covering each status line).

## Notes
- `src/ui/shell/logText/stats.ts` calls `nameOf(e.actor)`, and `LogPanel.tsx` only knows the party's names, so any other id falls back to `#id`.
- The combat lines use `who()` with the monster's def from the event. The status events may need to carry it too. ETH-369 did the same for other lines.
- Merged duplicate [ETH-419](ETH-419-monster-names-in-status-lines.md): ETH-414 fixed this for one line only (The Last Chandler's own), and its event fields can be reused here.

## Log
- 2026-12-23: Found in the Wave 15 browser check. Older than the wave. Not placed in a wave yet.
- 2026-12-23: Widened to the door line, seen in the Wave 16 browser check.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-26: Raised to P2 and merged duplicate [ETH-419](ETH-419-monster-names-in-status-lines.md) (exhaustive event-wording test and ETH-414 event fields) in the [M5.7 merge review](../M5.7-REVIEW.md).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate. Built together with ETH-438, in one PR: once status lines name monsters, a vent burning an unseen one could name it.
- 2026-12-29: Done in PR [#471](https://github.com/nk3668/ethuathia/pull/471) (code commit `253c080a`, bundled with ETH-438; no `STATE_VERSION` bump). Peer review owed (High: hidden state and event/log naming for unseen monsters). Exported `inSight`/`monsterActorFields` (two-way Grove keeper sight), added optional `actorDef`/`names`/`visible: false` across status/door/actionFailed/status-kill `died` events, gated `CORE_DISCOVERIES.doorOpened` on `visible !== false`, updated `logText/{stats,core,combat,floors}.ts` (including Grove keeper mentions in `who()`), and added `test/ui/monsterLogNames.test.ts`. Verification: targeted 7/7 files (113/113 tests) + `typecheck`/`lint`/`build` green on `253c080a`; full `npm run check` on `8fa3f521` passed 474/487 files (6,632/6,647 tests), with 4 existing test expectation updates fixed on `253c080a` (`statusEffects`, `statusKillCredit`, `throwWake`, `trapsReview`), `shell.test.tsx:140` resolved in `core.ts`, and 8 concurrent-load timeouts deferred to the quiet halfway check on `m61-swarm-b`. T0 20-seed compare: 0 metric delta, 6/20 hash diffs (`3, 4, 6, 12, 17, 20`) consistent with `track.codex` gating (not isolated field-by-field). Manual browser check not run in headless CLI. Side finds (left untouched): `moved`/`waited` remain `quiet: true` without `actorDef`/`names`; unseen vent-burn deaths still emit `died` without `visible: false`.
- 2026-12-29: The review of swarm B found that Poisoned could log a bare actor ID when it ticked and expired after the monster left sight. Those events and any shield absorption from the tick now stay quiet outside party sight. A real turn test checks the log and HP for unseen monsters, visible monsters and party members.
- 2026-12-29: Codex reviewed #471 in the Swarm B review (#480). Sol fixed hidden status ticks and expiry. Codex verified the fix in [#481](https://github.com/nk3668/ethuathia/pull/481) on `011e164c` with 28 focused tests, a browser log check and 20 identical seed hashes. Cross-harness review of the follow-up remains on the milestone list.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#481](https://github.com/nk3668/ethuathia/pull/481)).
