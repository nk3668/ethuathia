---
id: ETH-322
title: Make the per-floor turn limit work while combat rules keep firing
type: bug
status: in-progress
priority: P2
milestone: M5.5
epic: adventurer-ai
size: M
depends_on: [ETH-320]
created: 2026-12-16
updated: 2026-12-16
---

## Summary
The per-floor turn limit (`cond.floor_overstayed -> act.descend`, 1000 turns) is the safety net of CLAUDE.md §5.3. It never fires while a rule above it in `BASELINE_RULES`, such as flee or `rush_caster`, fires every turn. Make the net hold even when a foe stays in sight.

## Why
The ETH-320 diagnosis (Wave 5) found that on Underfold seeds 3 and 10 the party spent over 14,000 turns on one floor. The 1000-turn net never triggered because a flee or chase rule won every decision while the kiter was visible. ETH-320 breaks that particular loop. Any other loop where a rule always fires would still defeat the net.

## Acceptance criteria
- [ ] On a fixed-seed hand-built map, a party held on a floor by a rule that fires every turn still leaves (or makes some other bounded change) once the floor's turn budget has run out by a stated margin. Retreating the run stays the player's call: the net may descend, but never send the party home.
- [ ] The change is readable: a log and trace line says the floor's turn budget ran out and what the party does instead.
- [ ] It never cuts a fight short in a way that strands a hurt adventurer. The spec decides whether the net waits for combat to end, or for N turns without a kill.
- [ ] T0: if Old Delve hashes move, explain each case and get Nate's OK.
- [ ] The headless report (`npm run sim`) counts the net's firings as a permanent metric: per run, split down vs. climbing out, with the total and the runs affected in the summary, the seed and floor in the flagged list, and rows in `--compare` (Nate, 2026-12-16). A test covers the report field.
- [ ] The net works both ways: down with the party on the way in, and up toward the exit once the run is already heading out (never starting a retreat).

## Notes
- Options: a hard override past budget x 1.5 that ranks above flee and rush; count turns without progress (kills, exploration) rather than raw turns; or route it through stuck detection.
- Depends on ETH-320 so the two flee changes don't collide.
- Raised by the ETH-320 spec agent (Wave 5); Nate approved it as an item on 2026-12-16. Wave placement is for Nate, and it should land before ETH-166.

## Cause (found 2026-12-16)
The net is the baseline line `cond.floor_overstayed -> act.descend {regroup: false}` (`BASELINE_RULES`, `src/sim/ai/engine.ts`), and `chooseRule` takes the first rule whose condition holds and whose action resolves. About 25 baseline lines rank above it, and these can fire every turn on their own without making progress:
- `cond.fleeing -> act.flee` (the ETH-320 kiter loop; flight latches until HP is back to `FLEE_RELEASE_PERCENT`% or `FLEE_CALM_TURNS` calm), then `act.hold_position` and `act.rest` (`cycle_blocked_leaving`) for a cornered one.
- `act.cast_ability` (heal/escape casts while running), `act.consume_corpse`, urgent item rules (quaff, drop), `cond.stuck -> act.back_off`.
- `cond.in_harmful_zone -> act.leave_zone`, `act.hold_range` (Back line / Keep away picks), `act.attack_adjacent` (a foe that regenerates or cannot be hurt keeps the fight going), `act.hunt_zone_owner` (ETH-323), `act.shoot`, `act.ambush`, `act.rush_caster`, `act.seek_helpful_zone`, `act.seek_corpse`, the ration/prefight item rules, `act.seek_fallen_ally`.
- Rules in the same band that only shift with the net: `heading_out` ones (the net is inert then, `act.descend` returns null once the party heads out) and the quests rules (relic fetch).
Two more weaknesses, apart from rank. (1) `act.descend` resolves to null when no stairs down are known, the stairs are unreachable (the flee-zone block), the party is heading out, or the floor is the bottom one, and then the net silently falls through to whichever rule loops. (2) The cap is raw turns since first arrival, so a party that is legitimately fighting through a big floor is also at the cap; the net cannot tell a loop from slow progress, which is why it cannot simply be moved to the top.

## Spec
**Player-visible behavior.** A floor has a turn budget (the existing cap: 1000 turns, more for large floor types, scaled by the stance's `floorCapPercent`). Once the party has been on a floor for 1.5 times the budget **and** has made no progress for 150 turns (no kill by the party and no new tile seen on the floor), the net latches for that floor: every adventurer heads for the stairs down and takes them, and flee, chase, hold-range, zone, shoot and item-errand rules no longer hold them back. The log says once per adventurer: "Floor turn budget spent: 1520 turns here (budget 1000), and no kill or new ground for 150 turns. Heading down the stairs; running, chasing and errands are off until the next floor." The trace line on each decision names the same rule and condition. It never retreats the run: if there are no known or reachable stairs down, or this is the bottom floor, it does nothing (the run goes on exactly as now, and the log says "no way down known" once); the Fall back stance stays the player's tool.

**Scope.** Baseline AI only (`src/sim/ai/engine.ts`, `src/sim/floors/rules.ts`, small `AiMemory` field, event kind). No change to content, flee/rush/zone rules, ETH-320's give-up or ETH-323's tolerance (this is the net behind them), and no change to the heading-out loops (the up-trip is the player's call and has its own `cycle_blocked_leaving` rest; filed as an idea if traces show it).

**Design.**
- New condition `cond.floor_budget_spent` (floors domain, beside `cond.floor_overstayed`): true when `turnsOnFloor >= floorTurnCap * floorCapPercent/100 * 1.5` and `state.turn - progressMark >= NET_IDLE_TURNS (150)`, or already latched for this floor. Detail: "1520 turns on this floor, the budget is 1000, no kill or new ground for 150 turns". Constants `FLOOR_NET_MARGIN = 1.5` and `FLOOR_NET_IDLE_TURNS = 150` next to `FLOOR_TURN_CAP`.
- Progress mark. New optional `AiMemory.floorNet?: { floor: FloorId; mark: number; seen: number; kills: number; latched?: boolean }`, updated each decision by a helper `checkFloorNet(ctx, emit)` in a new `src/sim/ai/floorNet.ts`, called in the engine beside `checkFutileFlee`. A floor change resets it (mark = now); a rise of `explored(state, floor).seen` or of the run kill count moves `mark` to now. Both counters are party-wide, so each adventurer's mark agrees to within a turn. Latching sets `latched = true` and emits one `floorBudgetSpent` event (new kind in `coreEvents.ts`, AI log category, no highlight or chronicle moment, not counted in the stuck stats, like `zoneTolerated`).
- New baseline line `{ cond.floor_budget_spent -> act.descend {regroup: true} }`, placed right after the urgent item rules and `cond.stuck -> act.back_off`, before `cond.fleeing`. It sits below `act.cast_ability` and quaffing healing (those keep the hurt alive and do not move the party), and above everything that loops. Because the whole party's condition is party-wide, all members switch at once and `regroup: true` makes them gather at the stairs and go down together (formation rules still hold: a straggler is waited for until the existing `WAIT_STUCK_TURNS` drop, then the others' `regroup` wait ends like any gather). The old `cond.floor_overstayed` line stays as the earlier, politer cap (it fires first in the normal case and lets flee/fight finish).
- "Never strand a hurt adventurer": the condition is false while that adventurer is below `BASELINE_FLEE_PERCENT` HP with a hostile adjacent AND the progress idle time is under `2 * FLOOR_NET_IDLE_TURNS` (so a real fight to the death has 300 turns of grace, and then the hard override applies; a loop where a foe regenerates never lasts 300). Fights that do produce kills reset the mark, so a long, winning fight never trips it.
- Latch lifetime: until the party reaches a new floor (arrival resets `floorNet`). A kill while walking to the stairs does not unlatch it (otherwise the loop resumes for 150 more turns).
- Codex/tooltip: the condition and the rule line carry descriptions ("A safety net behind the turn cap..."); the Codex lists conditions generically, so no new entry. `floorNetProblem(memory, turn, nextEntityId)` in the engine invariant (`core.aiMemory`), like `futileProblem`.

**Edge cases.** No stairs known: nothing happens, falls through (logged once). Bottom floor: inert. Heading out: inert (descend null). Possession: no decisions, so nothing; a stale `floorNet` is harmless. Multiple adventurers: each emits its own event once (party log lines of the same text, as with `zoneTolerated`). Stance `Cautious`/`Delve` floor cap percent applies to the budget. A dropped (stuck) net rule is skipped for 20 turns like any rule.

**Affected systems.** `src/sim/ai/engine.ts` (one line, one call, invariant), `src/sim/ai/types.ts` (`AiMemory.floorNet`), new `src/sim/ai/floorNet.ts`, `src/sim/floors/rules.ts` (condition, constants), `src/sim/coreEvents.ts` and `src/ui/shell/logText/core.ts` (event kind and its AI log mapping, plus its `test/ui/logText.test.ts` case), `docs/ARCHITECTURE.md` (§11.6 guard note). Lane C (ETH-328) touches `zoneAi.ts`/`zoneHunt.ts`: no overlap; the shared hot spots are the one rule line and the engine call site.

**Save impact.** One new optional memory field and a new event kind; absent in old saves and snapshots, like `futile` and `zoneDodge`. No `STATE_VERSION` bump (to confirm with Nate, as in ETH-320/323 Q4).

**Tests.** `test/sim/floorNet.test.ts`, fixed seed, hand-built map: (1) a Swift kiter in the ETH-320 shape that keeps the flee rule firing: before the fix the party stays past 1.5 x budget; after, it takes the stairs after the idle window with one log line and no `stuck` events; (2) a winning long fight (kills every 100 turns) never latches; (3) hurt with a foe adjacent: waits out the 300-turn grace, then goes; (4) no stairs known: no latch effect, event says so once; (5) latch persists through a kill and clears on the next floor; (6) never emits a retreat (`leaving` stays null); (7) the whole party gathers and descends together; (8) invariant and serialize round-trip of `floorNet`; (9) logText mapping. Plus the ETH-320 stall map from `test/sim/` re-run with the net as the only protection (ETH-320's give-up disabled) to show the net alone ends it.

**Expected T0.** Old Delve 20 seeds: metrics identical expected (the net should never fire where floors take 200-300 turns); all state hashes move because the rule list is serialized (ETH-323 precedent); I will show the hashes match again with the one rule line commented out, so every move is explained as hash-only. Underfold 20 seeds smoke: the same or fewer turn caps and stuck events (ETH-324's seed 6 may be the first real catch; if its cause is a rule defeating this net, it is folded in here).

**Size.** S to M.

## Decisions (Nate, 2026-12-16)
Q1 c (both: 1.5 x cap and 150 turns of no progress). Q2 b (300-turn grace for a hurt adventurer with a foe adjacent). Q3 changed: the net works in both directions. Going down it uses `act.descend` with `regroup: true`; once the run is already heading out it walks up like `act.retreat_run` does, through its own action id `act.floor_net`, so it never starts a retreat. No known or reachable stairs, or the bottom floor: it does nothing, with no explore fallback. Q4 a (baseline rule line, hashes move). Spec amendments: the action is `act.floor_net` (not `act.descend` directly); the `floorBudgetSpent` event has `dir: 'down' | 'up'`; the latch only happens when a way to the stairs is known; the headless report counts firings by direction. ETH-324 was dropped, so nothing folds in.

## Questions for Nate (answered above)
1. **What counts as the budget?** (a) Raw turns only, 1.5 x cap (simple, but cuts a slow winning fight short). (b) Turns without progress only, no raw budget (precise, but no player-visible "budget"). (c) Both, as specced: past 1.5 x cap and 150 turns with no kill and no new ground. **Recommend (c):** the player-readable budget stays the anchor and slow progress never trips it.
2. **How is a hurt adventurer protected?** (a) Wait for combat to end (no foe in sight): reopens the kiter loop, since the foe stays in sight. (b) As specced: while hurt with a foe adjacent, 300 turns without a kill grace, then the net applies anyway. (c) No protection (net always wins): simplest, but can walk a 5% HP adventurer away from a foe. **Recommend (b).**
3. **What does the net do?** (a) Descend only, as a party with `regroup: true` (specced); inert without known stairs. (b) Also fall back to exploring for stairs (a second rule line, `cond.floor_budget_spent -> act.explore`) so a floor with unseen stairs is also bounded; more of the loop surface covered, one more rule line. (c) Descend without waiting for anyone (`regroup: false`, like the old line): ends loops fastest but splits the party. **Recommend (a) for now, (b) if Underfold traces show unknown-stairs loops:** CLAUDE.md wants the party together, and unknown stairs after 1500 turns mostly means a different bug.
4. **Where does it live and what about hashes?** (a) A baseline rule line (specced): visible in the rule list and trace; all Old Delve state hashes move (rule list is serialized, ETH-323 precedent), metrics identical, no `STATE_VERSION` bump. (b) An engine pre-check before `chooseRule` (like gear orders): no hash move, but it is hidden from the rule list and needs a synthetic rule ref for the trace. **Recommend (a),** consistent with ETH-323's accepted precedent.

## Log
- 2026-12-16: Created from a Wave 5 off-story idea (Nate approved).
- 2026-12-16: Placed in M5.5 Wave 8 beside ETH-324 (Nate: done before ETH-166).
- 2026-12-16: Started in M5.5 Wave 8 (branch `m55-wave-8`). Nate: standing go-ahead to merge once verified; at most two builders at a time.
- 2026-12-16: Cause found and spec written (Phase 1). Waiting for Nate's answers before building.
- 2026-12-16: Nate answered Q1 c, Q2 b, Q3 changed (both directions: down with `regroup: true`, up while already heading out, never a retreat start; no explore line), Q4 a. Nate also asked that the headless harness track how often the net fires as a permanent report metric (down vs. climbing, total and runs affected, seed and floor visible, `--compare` rows). ETH-324 dropped (seed 6 wins on 026636c).
- 2026-12-16: Built (Phase 2). `cond.floor_budget_spent -> act.floor_net` after `cond.stuck`, `src/sim/ai/floorNet.ts`, `AiMemory.floorNet`, `floorBudgetSpent` event (log only), tooltips, ARCHITECTURE note, tests (`test/sim/floorNet.test.ts`, logText, headless report). Headless: `SeedResult.floorNet`, summary line, flagged-list entry with seed and floor, `--compare` rows. `npm run check` green. **T0 Old Delve 20 seeds vs 026636c:** every per-seed metric and the summary identical; all 20 state hashes differ. Cause: the new rule line in each adventurer's saved rule list plus the new `AiMemory.floorNet` memory field every adventurer now carries (it is written from the first decision). With the rule line commented out and `checkFloorNet` returning early, all 20 hashes match base exactly, so nothing else moved; the net fired 0 times in the 20 seeds. **Underfold 20 seeds vs base:** identical results (18 wins, 1 wipe, 1 cap = seed 14 as in ETH-323's diagnosis, 93 stuck events both); the net fired 0 times in 20 runs.
- 2026-12-16: Review round (Opus), all fixed: (1) the budget counts from this visit's arrival (`AiMemory.floorNet.arrived`), not `floors.arrived` (first visit only), so a floor re-entered on the way home starts afresh; event and trace use the same turns. (2) No down-direction net under the Fall back stance (condition and action). (3) The hurt grace is party-wide: while any living party member on the floor is hurt with a foe adjacent, nobody latches until 300 idle turns. (4) It latches only when the stairs are known and reachable (`floorNetWay`, the same test the action uses). (5) A latch set going down is re-evaluated when the run turns home, so the event and harness count carry the right direction. (6) While the party is still gathering at the stairs the action returns a wait, not null (and is marked idle, so stuck detection leaves the wait alone). (7) Wording: it ranks above the baseline's running, chasing, zone and errand rules, not above the player's own tactic rows. (8) The kill count is the run total; accepted (the party is on one floor). (9) Tests renamed and extended (unknown stairs, bottom floor, next-floor clear, return trip, Fall back, party-wide grace by latching, kills keep coming, direction flip, gather wait). (10) `floorNetProblem` checks `latched`, `dir` and that the floor was reached.

