---
id: ETH-323
title: Stop adventurers stalling on act.leave_zone near a Thurifer's censer smoke
type: bug
status: in-progress
priority: P1
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-16
---

## Summary
In the Salt Catacombs (Underfold stratum 4) adventurers near a Thurifer spend many turns on `act.leave_zone` without getting anywhere, and this is the most common cause of stuck events in the Underfold smoke runs. Find the loop and make leaving a harmful zone always end in progress or a fight.

## Why
Found in Wave 5 while measuring ETH-252 (2026-12-16): the Catacombs censer `act.leave_zone` stalls near Thurifers dominate the Underfold stuck-event mix. The censer is a positioning tool, not a trap (ETH-140 spec: adventurers step out of harmful zones through `cond.in_harmful_zone` and `act.leave_zone`), so a stall means the escape logic fails. Stuck events hide other problems in the sim reports, so Nate wants this fixed before the M5.5 capstone (ETH-166). Design: `CLAUDE.md` §5.3 (stuck detection, competent baseline).

## Acceptance criteria
- [ ] The cause is found and written in this item (likely suspects: no safe tile in reach because the Thurifer re-lays the cloud where the party stands, a zone that covers the only exit, or `act.leave_zone` winning every decision while a foe stays in melee).
- [ ] A sim test on a fixed seed with a hand-built map reproduces the stall before the fix and shows the adventurer leaving the smoke or fighting the Thurifer after it, with no stuck event within the stated turns.
- [ ] Underfold 20-seed smoke: stuck events on Catacombs floors (10 to 14) fall clearly; no new turn-cap or stuck seeds elsewhere.
- [ ] T0 identity on the Old Delve (20 seeds). Old Delve zones (ETH-209) use the same rule, so if hashes move, explain each case and get Nate's OK.
- [ ] A log or trace line says why the adventurer stopped trying to leave, if the fix adds a give-up.

## Notes
- ETH-320's futile-flight give-up (`AiMemory.futile`) is a possible model for a bounded give-up.
- Overlaps in spirit with ETH-322 (the per-floor net while rules keep firing); keep the fix specific to zones here.

## Cause (found 2026-12-16)
Reproduced with `npm run sim -- --seeds 20 --dungeon underfold` (seeds 1 to 20, using a temporary stuck-event printout that is not committed). The run logged 115 stuck events. 67 of them are on floors d11 to d14 (the Salt Catacombs and its edges), and 25 of those 67 are `act.leave_zone` (d12: 7, d13: 14, d14: 4). Another 23 on d11 to d14 are `act.explore`, which looks like the same loop caught on the other rule (not traced one by one). `act.leave_zone` is 30 of the 115 overall; the other 5 are on d17 to d19 (Thornseed patch, the same rule on a damaging zone). Every seed meets Thurifers in the Catacombs.

It is a two-tile flip-flop, not a loop inside `act.leave_zone`. Trace, seed 6, floor d12, turns 5606 to 5616 (a party of one, Brannoc; the Thurifer stands 4 to 6 tiles down the same corridor):
- T5606: Brannoc at (41,29) explores toward unexplored ground "10 turns away". The Thurifer lays Censer smoke at (42,29), radius 1, 5 turns, so (41,29) is covered.
- T5607: `cond.in_harmful_zone` fires and `act.leave_zone` steps back to (40,28). From there the smoke tiles and the Thurifer are out of sight (`foes` empty).
- T5608: `penalizeHarmfulZones` only adds its +12 cost to zone tiles the party can see right now, so from (40,28) the smoke is free and the route through it is the short one (10 turns). Explore steps back to (41,29). There the zone is visible, the penalty applies and the same goal reads "34 turns away", but the step in is already made, and the next decision is `act.leave_zone` again.
- This repeats every other turn. The Thurifer re-lays the smoke as soon as Brannoc is in sight again (zone lasts 5 turns, cooldown 6, so smoke is up most of the cycle) and walks closer, but never reaches melee because the party keeps stepping out of its sight. After 10 decisions inside a 1-tile radius with nothing new seen, `checkProgress` drops the rule ("No progress in 10 turns ... Giving up on Leave hazard for 20 turns"), `act.back_off` walks away 5 tiles, and the same thing starts again later.
- Seed 4, floor d13, turns 7219 to 7231: the same pattern at (60,10) and (60,11), with the Thurifer visible at (60,6), 4 tiles away. Nothing fights it: it is not a bolt caster (`cond.in_bolt_range` is false), the adventurer has no ranged weapon, so `act.explore` wins every turn the actor is not standing in smoke.

Suspects from the item, checked: no safe tile in reach (false, the tile one step back is always free); the Thurifer re-lays smoke on the party (true, but only because the party walks back into its sight); `act.leave_zone` winning while a foe is in melee (false, no foe was adjacent). The real causes are (1) the smoke sits on the only practical route and the avoidance cost depends on what is visible, so the route choice flips every tile, and (2) nothing makes the party commit: a zone that only makes them queasy (no damage) is treated like a deadly one however often they have stepped out. Old Delve zones use the same rule and would loop the same way, but the Old Delve has few harmful zones (to be confirmed by the T0 run).

## Spec
**Player-visible behavior.** An adventurer who keeps stepping out of the same health-safe zone and walking back in stops dodging it: after the third step-out within 24 turns, they push on through the smoke (queasy for a few turns) and carry on exploring or fighting what is in reach, instead of flip-flopping. While they tolerate the smoke and the foe that laid it (the zone's owner, e.g. a Thurifer) is in sight, they go for that foe and attack it (Q3 b, Nate), and the log names it: "going for Thurifer: its smoke". The AI log says the give-up once. Damaging zones (Thornseed) are still dodged as now.

**Scope.** Zone avoidance only (`src/sim/combat/zoneAi.ts` and its call in `src/sim/ai/engine.ts`). ETH-322 stays the general per-floor net. No change to the Thurifer's stats, the censer ability or any content.

**Design.**
- New optional `AiMemory.zoneDodge?: { floor: FloorId; leaves: number; since: number; tolerate?: { until: number } }`. A helper `checkZoneDodge(ctx, emit)` in `src/sim/combat/zoneAi.ts`, called from the engine beside `checkFutileFlee`. Each decision whose chosen action is `act.leave_zone` adds 1 to `leaves` (reset when the count is older than `ZONE_DODGE_WINDOW` = 24 turns, or on a floor change). At `ZONE_DODGE_LEAVES` = 3, if every harmful zone covering the actor has no damage tick (status-only: Censer smoke), set `tolerate = { until: turn + ZONE_TOLERATE_TURNS }` (40) and emit one `stuck` event with a plain-language `detail`.
- While `tolerate` is live on the actor's floor, `harmfulZonesAt` and `penalizeHarmfulZones` skip status-only zones for this actor, so `cond.in_harmful_zone` is false and the explore cost is the same inside and outside the smoke (this also removes the visibility flip-flop). Damaging zones are never skipped. Tolerance gives no immunity: the status still applies and the log still shows it.
- Trace and log text (its own event `zoneTolerated`, not `stuck`, so it stays out of stuck counts; rule `act.leave_zone`): "Stepped out of Censer smoke 3 times in 24 turns and walked straight back in: it only makes me queasy (no damage), so pushing through it for up to 40 turns." The `act.leave_zone` and `cond.in_harmful_zone` descriptions (tooltips) gain: "after stepping out of the same harmless zone three times in 24 turns the adventurer stops dodging it".
- **Zone owner as priority target (Q3 b).** New condition `cond.zone_owner_in_sight` and action `act.hunt_zone_owner` (a baseline rule above `act.leave_zone`). The owner comes from the zone record (`GroundZoneRecord.owner`), so no monster id appears in the rule. It fires only while the adventurer is tolerating a status-only zone and that zone (or one it can see) is still live, only when the owner is alive and visible, and not for a Back line or Keep away adventurer, a Healer or Scout, one with a ranged weapon, or a party that is heading out. The rule sits after `act.attack_adjacent`, so a foe in reach is fought first. The target is the owner of the zone under the adventurer, else the nearest visible tolerated zone's owner. It walks to the owner and attacks when adjacent; the trace reads "going for <name>: its smoke". If the owner is unreachable the chase gives up after 30 move decisions without reaching it, for 200 turns, with one `stuck` line (`AiMemory.zoneDodge.hunt/huntOff`). With no owner in sight or none alive, normal behavior applies.
- Both new ids are registered conditions/rule actions, so the Codex lists them like other AI conditions (tooltips in their `description`).

**Edge cases.** Party of several: the memory is per adventurer, so each decides after their own step-outs (they tend to trigger together because they share the smoke). A damaging zone overlapping a status-only one: no tolerance (any damage tick blocks it). Zone expires before 40 turns: harmless, `tolerate` just lapses. Floor change: memory cleared. Low HP: the flee and potion rules sit above `act.leave_zone` and still win. Possession: no decisions, so nothing changes; an expired `tolerate` may linger harmlessly like `futile`.

**Affected systems.** `src/sim/ai/types.ts` (`AiMemory.zoneDodge`), `src/sim/combat/zoneAi.ts` (helper, filters, constants; 283 lines now, fine), `src/sim/ai/engine.ts` (call, plus a `core.aiMemory` invariant for the new field), tooltip strings. Nothing in `src/content/`, `src/meta/` or `src/ui/` beyond that.

**Save impact.** A new optional field, unset in existing saves and snapshots, like `futile`, `fleeCycle` and `boxedIn` (ETH-320 precedent: no `STATE_VERSION` bump and no migration; see Q4).

**Tests.** (Q3 b adds: no hunt before tolerance starts; hunt once it does; no hunt with the owner dead; the chase gives up and says so once; the hunt closes in on a Thurifer.) New `test/sim/zoneDodge.test.ts` (fixed seed, hand-built map as in `test/sim/zones.test.ts`): a corridor with a status-only zone one tile ahead of the actor, re-laid every 6 turns by a stationary owner out of the actor's sight (the seed 6 shape). Before the fix the actor alternates between two tiles for 10+ turns and a `stuck` event with `act.leave_zone` fires. After: no `stuck` event within 60 turns, the actor passes the zone or fights the owner, and the give-up line appears once. Also: a damaging zone is never tolerated; the counter resets after 24 quiet turns; invariants hold; serialize round-trip keeps `zoneDodge`.

**Expected T0.** Old Delve (20 seeds): a hash moves only where a run has 3 status-only-zone step-outs inside 24 turns, which should be rare or never (to be measured). Any move gets explained case by case. Underfold 20 seeds: the 25 `act.leave_zone` stuck events on d12 to d14 (and the 23 `act.explore` ones if they are the same loop) should fall to near zero, with no new cap or stuck seeds elsewhere. The d17 to d19 Thornseed ones stay (damaging zone), see Q2.

**Size.** S holds (one memory field, one helper, one test file, tooltips).

## Questions for Nate
Answered 2026-12-16: Q1 a, Q2 a, Q3 b (priority target while tolerating), Q4 a.

1. **How should the party stop flip-flopping?** (a) Tolerate after repeated step-outs, as specced: give up dodging a harmless zone after 3 in 24 turns. (b) Fix only the route cost (remember zone tiles for their lifetime so explore avoids them from out of sight); the AI keeps dodging, but when the smoke is on the only corridor the party still loops. (c) Both. **Recommend (a):** it ends the loop whether or not another route exists, and the tolerance skip also makes the route cost consistent. (b) can follow later if Underfold traces still show detours.
2. **Which zones may be tolerated?** (a) Status-only zones (Censer smoke), never damaging ones. (b) Any zone once HP is above a threshold. **Recommend (a):** damage is a real cost the player may want dodged; the 5 Thornseed stuck events (d17 to d19) become a separate `idea` item instead of widening this one.
3. **Should the party go after the Thurifer?** (a) No new action: pushing through lets exploring and melee proceed, and the Thurifer is weak (26 HP, 3 damage). (b) Make the zone's owner a priority target while tolerating. **Recommend (a):** (b) adds a new targeting rule and balance questions; if Underfold runs show the Thurifer kiting forever, ETH-166 can ask for it.
4. **Hashes and save version?** (a) Accept Old Delve hash moves if each is explained to you, and no `STATE_VERSION` bump (optional field, ETH-320 precedent). (b) Require T0 identity on the Old Delve, which would limit the tolerance to the Underfold. **Recommend (a):** the rule is the same code path in both dungeons, and a dungeon-specific carve-out would be dead weight; expect little or no movement.

## Log
- 2026-12-16: Created on Nate's go-ahead (Wave 5 carry-over question 3: "prioritize these fixes soon").
- 2026-12-16: Started. M5.5 Wave 7 (ETH-319 lane A, ETH-323 lane B) on `m55-wave-7`; branch `eth-323-censer-stall`, worktree `.claude/worktrees/eth-323`. Claude (Sonnet builder, Opus orchestrator). Peer-review priority: High (AI rules; may move Old Delve hashes).
- 2026-12-16: Cause found and spec written (Phase 1). Waiting for Nate's answers to the questions before building.
- 2026-12-16: Nate answered: Q1 a (tolerate after 3 step-outs in 24 turns), Q2 a (status-only zones only; the Thornseed damaging-zone stall is ETH-328), Q3 b (go after the zone's owner while tolerating, named in the trace), Q4 a (Old Delve hash moves OK if each is explained, no STATE_VERSION bump). Spec updated for Q3 b; Phase 2 building.
- 2026-12-16: Built (Phase 2), commit c9e3904 on `eth-323-censer-stall`. `npm run check`: typecheck and lint clean, tests green (soak, headless and runSummary timed out once under full-suite load, pass alone). **T0 Old Delve, 20 seeds vs base 3ca68d3:** every metric identical, but all 20 state hashes differ. Cause: the new baseline rule `cond.zone_owner_in_sight` -> `act.hunt_zone_owner` is part of each adventurer's saved rule list (same as the ETH-042 precedent). With that one rule line removed, all 20 hashes match, so tolerance never fired in an Old Delve seed and nothing else moved. **Underfold smoke, 20 seeds, same seeds vs base:** wins 18/20 (base 16/20), wipes 2 (base 4), 0 turn caps both. Stuck events: base 115 (act.leave_zone 30, act.explore 29); now 299, of which 255 are the new one-line "Stepped out of Censer smoke 3 times..." tolerance notices (they use the `stuck` event type, so the harness counts them; the log wants them) and 0 are chase give-ups. Genuine stuck events: 44 (base 115). act.leave_zone: 30 -> 4 (the 4 left are damaging-zone ones on d16 to d20, ETH-328); d11 to d14 explore: 23 -> 1; d12 to d14 leave_zone: 25 -> 0.
- 2026-12-16: Review round (Nate decided): the tolerance notice is its own event kind `zoneTolerated` with an AI log mapping, no highlight, no chronicle moment, and it does not count in the headless `stuck` column, soak `MAX_STUCK_PER_RUN`, `CHRONICLE_STUCK` or the UI goal-dedupe clear; the chase give-up stays a `stuck` event. Fixes: hunt rule moved below `act.attack_adjacent`; no hunt for Back line, Keep away, Healer, Scout, ranged weapon, or while leaving; waits count toward the give-up; `leaves` capped at 3; chase ends with tolerance or the zone; owner picked from zones that cover the actor or are visible (zone under the actor first, then nearest); `zoneStatusOnly` now means only mild statuses (no disabling, rooting, forced behavior or over-time effect); hunt code moved to `zoneHunt.ts`. Guards: log text/highlight/chronicle test for the new event in `test/ui/logText.test.ts`, and ARCHITECTURE zones paragraph. Note: inserting a baseline rule shifts the indices of later baseline rules in old saves (rule refs in memory and logs); harmless, same as earlier baseline additions.
