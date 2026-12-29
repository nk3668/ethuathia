---
id: ETH-444
title: Stop kept flights freezing under caster fire and fix tautological ETH-420 test
type: bug
status: done
priority: P2
milestone: M6.1
epic: adventurer-ai
size: M
depends_on: [ETH-420]
assignee: codex
created: 2026-12-26
updated: 2026-12-29
---

## Summary
Stop a cornered adventurer from standing motionless in `act.hold_position` under caster fire when another threat keeps `memory.fleeing` alive, and repair the tautological ETH-420 unit test.

## Why
After giving up on Caster A (`futile.cornered`), if Threat B keeps `memory.fleeing !== null`, `ACT_RUSH_CASTER` (`src/sim/combat/roles.ts:333-335`) skips Caster A for the entire flight. With no escape step, the hero falls through to `act.hold_position` for up to `FLEE_HOLD_TURNS + 1` (13) turns under bolts, then rushes 1 step and restarts flight (`src/sim/combat/threat.ts:132-192`). Reproduced 6 consecutive `act.hold_position` turns until the Weeping Shade ran out of MP. This likely accounts for ETH-420's unexplained Underfold stuck rise (21 -> 26) and will be amplified once [ETH-425](ETH-425-futile-flight-keeps-other-threats.md) lands. Separately, `'ends a kept flight on the decision that gives up, if HP is already back'` in `test/sim/fleeCorneredCaster.test.ts:160-169` sets HP to 60% before the first `decideAfter`, so it never reaches `rushed === 2`.

## Acceptance criteria
- [x] In the cornered multi-threat case, prevent suppressing `act.rush_caster` from causing prolonged `act.hold_position` waits under caster fire followed by immediate flight-restart cycles.
- [x] Preserve the ETH-420 fix against `act.flee` / `act.rush_caster` ping-pong and keep compatibility with [ETH-425](ETH-425-futile-flight-keeps-other-threats.md).
- [x] Fix `'ends a kept flight on the decision that gives up, if HP is already back'` in `test/sim/fleeCorneredCaster.test.ts:160-169` so HP rises to 60% between the first and second `act.rush_caster` decisions and asserts `futile.foes` contains `shade.id`.
- [x] Add a regression test for a cornered hero facing a Weeping Shade plus a second threat (`bone_gnawer` or ranged threat) verifying no prolonged `act.hold_position` freeze.

## Spec (approved by Nate, 2026-12-29)

### Outline
- **Adds:** a hurt adventurer who is trapped under a caster's fire turns and fights, instead of standing still.
- **Main parts:** one more way for a flight to give up, beside ETH-320's and ETH-420's, using the same memory. Plus the repair of one test that proves nothing.
- **The player sees:** at most a couple of turns of holding still, then a fight. The AI trace says why.
- **Out of scope:** ETH-425's give-up on faster pursuers, which casters count as in range (ETH-336), casters out of MP, the 35% and 60% levels, the rule order, balance.
- **Decision (Nate, 2026-12-29):** turn and fight everyone. Not chosen: rushing whenever trapped, or a shorter hold.

### Cause (reproduced on 2219daf7)
A Vanguard at 30% HP in a dead end, with a weeping shade 2 tiles away and a bone gnawer (or gloam rat) at 5. The actions are rush, flee, rush, flee, then **8 turns of `act.hold_position`**.
1. The second rush puts the shade in `memory.futile`. The other foe keeps the flight going.
2. During a flight, `act.rush_caster` skips casters already given up on. `act.flee` has no step, so `act.hold_position` takes the turn.
3. Nothing ends that until a foe steps next to them, or `FLEE_HOLD_TURNS` (12) runs out. Below 35% HP a new flight then starts at once.

### The fix
- **Where:** `updateThreatMemory` in `src/sim/combat/threat.ts`, right after `fleeing.held` is updated.
- **When:** `fleeing.held` has reached a new constant `FLEE_PINNED_HOLDS = 2` (`fleeConfig.ts`), **and** a visible enemy the flight already ignores (`ignoresFutileFoe`) has the adventurer in reach (`reachesWithOffence`).
- **Then:** every foe still being run from, seen or freshly remembered (`fleeMarks`), joins the futile memory through `rememberFutileFoes(..., null)`, and the flight ends. If there are none, the flight just ends.
- All of them must join. Ending the flight alone restarts it on the next decision below 35% HP.
- `act.rush_caster` keeps its skip during a flight, so ETH-420's loop stays closed. A foe not in that memory can still start a new flight.
- With no caster firing, the 12-turn hold stays as it is.
- **ETH-425:** the check reads `futile.foes`, not only `cornered`, so it also covers faster pursuers once that item keeps their flight going.
- **Saves:** no new field and no `STATE_VERSION` bump.

### What it says
- The trace reuses `act.flee`'s line: "no way to run from the weeping shade and the bone gnawer: standing to fight". No `stuck` event, as in ETH-420.
- The help text of Flee, Fleeing and Hold position mentions it.

### Prototype (in memory, seeds 1–20)
| | Old Delve, 1 | Old Delve, 4 | Underfold, 4 |
|---|---|---|---|
| Turns held under fire | 46 → 22 | 69 → 44 | 80 → 23 |
| Holds of 4 turns or more | 2 → 1 | 5 → 1 | 6 → 0 |
| Longest hold | 20 → 4 | 12 → 4 | 25 → 3 |
| Deaths | 16 → 16 | 33 → 30 | 80 → 80 |
| Mean depth | 9.10 → 9.15 | 10.40 → 10.40 | 8.70 → 8.70 |
| Stuck events | 4 → 6 | 8 → 9 | 5 → 7 |

- The prototype applied the rule inside `act.hold_position`, so Codex's numbers may differ a little.
- The small rise in stuck events is not explained. Codex traces it by rule and reports the cause.

### Tests (`test/sim/fleeCorneredCaster.test.ts`)
- The dead end above, with a bone gnawer and with a gloam rat: never more than 2 holds in a row under fire, both foes in `futile`, no flee and rush flipping, invariants clean. It must fail without the fix.
- With no caster in reach, or a silenced one, the hold lasts as before.
- A new third threat still starts a flight afterwards.
- A faster pursuer in `futile.foes` but not in `cornered` also triggers it (for ETH-425).
- A remembered foe out of sight is included. Save and load mid-hold gives the same result.
- **Repair** `'ends a kept flight on the decision that gives up, if HP is already back'`: first rush at 50% HP, raise HP to 60%, second rush. Assert that the flight is null, `futile.foes` contains `shade.id` and the rat is still in `fleeThreats`.
- ETH-320's and ETH-420's other tests stay unchanged.

### Gates
- `npm run check` once, on the commit handed over.
- 20 seeds before and after in the three setups above, with deaths, depth and stuck events by rule. Results will differ from the base, because the AI changes.
- Peer review: **High** (AI rules), by Claude or Gemini after the merge.

## Notes
Coordinate with [ETH-425](ETH-425-futile-flight-keeps-other-threats.md) and [ETH-336](ETH-336-zone-caster-response.md) when designing the kept-flight cornered response.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #414 / #416, ETH-420).
- 2026-12-28: Planned for M6.1 wave 2, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-29: Claude reproduced the freeze on `m61` (2219daf7), measured two fixes in memory over 20 seeds in three setups, and wrote the spec. Nate chose to turn and fight every foe, and approved the spec. Wave branch `m61-wave-2`, for Codex to build.
- 2026-12-29: Codex started the approved spec on `eth-444` in `.claude/worktrees/eth-444` from `m61-wave-2` at `fbc56d68`.
- 2026-12-29: Built at `26494398`. Four regressions failed before the fix. Both dead ends held a third time, and the remembered foe and faster pursuer cases kept the flight alive. All 28 focused cases passed after the fix. The ETH-420 recovery test now verifies the first rush count, then raises HP and checks the shade and rat separately.
- 2026-12-29: Compared `fbc56d68` and `26494398` with the headless CLI, fresh baseline seeds 1–20, `--stuck-by-rule` and a local observer counting holds with a visible ranged threat in reach. Old Delve solo, Old Delve four and Underfold four respectively had 46 → 19, 69 → 44 and 80 → 23 holds under fire. Longest streaks fell from 13, 12 and 13 to two each. Deaths were 16 → 16, 33 → 27 and 80 → 80. Mean depths were 9.10 → 9.15, 10.40 → 10.40 and 8.70 → 8.70. No caps. Extended runs remain on hold.
- 2026-12-29: Stuck events by rule in [#469](https://github.com/nk3668/ethuathia/pull/469). Solo 4 → 5 added a cycle-blocked Rest on seed 15 after renewed flight from a shade and lector. Old Delve four 8 → 8 lost a Rest on seed 9 and gained an Explore stall on seed 10 (d12, actor 38, turns 3102–3112, Guard the front and Explore alternating between (21,17) and (21,16), as in ETH-466). Underfold 5 → 7 added two ETH-320 faster-pursuer give-ups after 24 decisions, seed 14 on d15 against hexspitting pollen-mites and seed 17 on d10 against a hexspitting swift cavern brute. No Hold position stuck events.
- 2026-12-29: Opened [#469](https://github.com/nk3668/ethuathia/pull/469) into `m61-wave-2`. Checked the published scope at `26494398` against `6382bdcf`. No scope findings, comments, review threads or CI checks listed. High priority (AI rules), independent review for Nate to arrange.
- 2026-12-29: `npm.cmd run check` on `26494398` passed typecheck and lint. Vitest passed 6,629 of 6,638 tests in the full run. Six timeouts and three WorkerHost timing assertions failed. The six affected files passed 83/84 serially. The remaining sectionsBoth timeout switched seeds on isolation, then the whole file passed 6/6 with the normal 20 s limit (Steady seeds 1 and 2 took 9.20 s and 8.27 s). All nine failures passed on targeted reruns. No test settings changed. Verified the test logs and the six simulation reports in the worktree’s `.sim-compare` directory.
- 2026-12-29: Claude checked scope and evidence for the wave (no findings) and merged #469 into `m61-wave-2` with Nate's go-ahead. High, so its peer review is owed (Claude or Gemini).
- 2026-12-29: Independent peer review by Antigravity / Gemini on [PR #475](https://github.com/nk3668/ethuathia/pull/475#issuecomment-8201661142): approved clean (1 minor non-blocking note on the recovery/calm race at the 2nd pinned hold matching the approved spec).
