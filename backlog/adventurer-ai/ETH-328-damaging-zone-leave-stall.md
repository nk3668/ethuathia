---
id: ETH-328
title: Stop adventurers stalling on act.leave_zone near damaging zones such as Thornseed patches
type: bug
status: in-progress
priority: P2
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: [ETH-323]
created: 2026-12-16
updated: 2026-12-16
---

## Summary
In the Petrified Grove (Underfold floors 17 to 19) adventurers still stall on `act.leave_zone` around damaging zones such as the Thornseed patch. ETH-323's fix only tolerates status-only zones, so these remain. Find a fix that ends in progress or a fight without walking adventurers through damage carelessly.

## Why
Found in ETH-323's Phase 1 diagnosis (2026-12-16): 5 of the 30 `act.leave_zone` stuck events in the Underfold 20-seed smoke come from Thornseed patches on d17-d19. They share ETH-323's cause (a two-tile flip-flop: `penalizeHarmfulZones` only costs zone tiles in view, so explore routes back in), but damaging zones are never tolerated under ETH-323 (Nate, ETH-323 question 2). Design: `CLAUDE.md` §5.3.

## Acceptance criteria
- [ ] The loop near damaging zones is reproduced with a hand-built map and fixed after (options to weigh at spec time: remembering out-of-sight zone tiles in route costs, tolerating a damaging zone above an HP threshold, or targeting the zone's owner as ETH-323 does).
- [ ] Underfold 20-seed smoke: `act.leave_zone` stuck events on Grove floors fall; no new caps or stuck seeds.
- [ ] T0 identity on the Old Delve, or each moved hash explained and accepted by Nate.

## Notes
- Builds on ETH-323 (`checkZoneDodge`, `AiMemory.zoneDodge`, zone-owner targeting).
- Should be placed before ETH-166 if Nate wants a loop-free dungeon for the capstone.

## Cause (found 2026-12-16)
Reproduced with `npm run sim -- --dungeon underfold --seeds 20` (a temporary stuck-event printout, not committed). 6 `act.leave_zone` stuck events, all Thornseed patch: seed 11 d16 (turn 9605), seed 2 d16 (11217), seed 10 d19 (13396), seed 7 d16 (9351), seed 19 d16 (9570), seed 14 d17 (11820). (ETH-323's count of 5 was one short; the smoke has no other damaging-zone stalls.)

It is the same two-tile flip-flop as ETH-323, with a different driver. Trace, seed 7, d16, turns 9339 to 9351 (a party of one, Bulwark Vanguard; two Thornsowers 5 to 6 tiles off at (40,40)):
- The only way on is a corridor through (46,46). The Thornsowers sow a patch at (45,45) and (47,44), radius 1, 6 turns, damage 2 a tick. They re-sow as soon as the cooldown (6) allows while the party is in sight.
- T9341: out of the patch at (47,46). `act.explore` then reports "heading for unexplored ground 94 turns away" (it was 7 turns away before the patches were seen: the +12 cost on each visible patch tile is already in that number, so the route through the patch is still the best one and there is no detour).
- T9342: explore steps back into the patch at (46,46) and takes 2 damage. T9343: `act.leave_zone` steps out to (47,46). Repeat. In 10 decisions: 5 steps into the patch, 5 ticks of damage (10 HP), no progress, then `checkProgress` drops the rule and `act.back_off` walks away.
- The ETH-323 suspects: the visibility flip-flop is NOT the cause here (the cost was applied; the route is legitimately through the patch). Remembering out-of-sight zone tiles therefore would not stop it. The cause is that explore walks onto a visible, live, damaging zone tile, which is exactly what Nate's ETH-323 rule forbids ("adventurers must not walk through damage carelessly"), and the zone lasts 6 turns, so waiting beats both walking in and walking around. The loop is bounded (a Thornsower has 6 MP and a sow costs 3, so 2 patches each, "its MP never comes back"), which is why it reads as a 10-turn stall plus 10 HP, not a permanent one.
- Hand-built reproduction: a 1-wide corridor, the actor 2 tiles from a radius-1 damaging zone laid across it (damage 2, 6 turns, re-laid every 7 turns by a stationary owner out of sight in a sealed pocket, as in `test/sim/zoneDodge.test.ts`), the stairs beyond it. Before the fix: the actor alternates between two tiles, takes damage 5+ times and a `stuck` event with `act.leave_zone` fires inside 20 turns. After: no damage taken, no `stuck` event.

## Spec
**Player-visible behavior.** An adventurer exploring or travelling no longer steps from safe ground into a live damaging zone (Thornseed patch, any zone with a damage tick). It holds just outside until the zone fades (at most the zone's remaining turns, 6 at most for known zones) and then walks on; the log says "waiting for the Thornseed patch to fade (4 turns)". Fights are not delayed: a foe in reach is fought by the rules above explore as now, and a party that is heading out (retreat or the return trip) or fleeing keeps moving. If the patch is re-laid on the waiting spot, `act.leave_zone` steps out as now, and after that the hold resumes. After waiting 12 decisions in all for one zone area without getting through (the owner keeps sowing), the adventurer walks through at full speed and says so once.

**Scope.** Zone avoidance in baseline movement only (`src/sim/combat/zoneAi.ts`, a small hook in `followMap` or in the explore and stairs movers). No change to the Thornsower, the Sow thornseed ability or any content. ETH-322 stays the general per-floor net.

**Options weighed.**
1. Remember out-of-sight zone tiles in route cost (zone memory with expiry). Fixes the ETH-323 visibility flip-flop, but here the cost is already applied and the route goes through anyway (the only corridor), so seed 7 would still walk in. Useful as a helper, not a fix. Cost: new per-actor memory field, save impact.
2. Tolerate a damaging zone above an HP threshold. Contradicts Nate's ETH-323 Q2 and spends HP on a 6-turn patch that expires by itself. Rejected.
3. Extend zone-owner targeting (`act.hunt_zone_owner`) to damaging zones. A Thornsower backs away from melee while its seeds recover, so the chase walks through the patches it leaves; it is also the opposite of "no careless damage". Rejected for this item (could be offered later as an opt-in habit).
4. **Recommended: hold outside a live damaging zone until it expires (a bounded wait), plus a bounded give-up.** Zones are short (6 turns), so waiting is cheap, it needs no new rule line (a hook in the movers, so no rule-list change and, expected, no Old Delve hash move), and a zone laid by a finite-MP owner cannot hold the party forever. Zone expiry is read from zones the party can see (`turnsLeft` of the visible zone record), not from hidden state.

**Design.**
- New helper `zoneHold(ctx, to: Pos)` in `zoneAi.ts`: returns a wait `Resolved` when the actor is party, not in a harmful zone now, `to` is covered by a live harmful zone that the party can see and that does damage (any `damage` effect, i.e. not `zoneStatusOnly`), the decision is not `cond.heading_out`/fleeing, no adjacent foe, and the hold budget is not spent. Detail text: "waiting for <zone> to fade (N turns)".
- Called by `act.explore` and the stairs/travel actions where they pick a step (via `followMap` with an option flag, so combat chasing keeps its own movement). `act.leave_zone` is unchanged.
- Memory: optional `AiMemory.zoneDodge.hold?: { turns: number; until?: number }` (extends the ETH-323 field, no new top-level field, so `engine.ts` and the `AiMemory` type change minimally). A decision spent holding adds 1 to `turns` for the same floor within `ZONE_HOLD_WINDOW` (30); at `ZONE_HOLD_MAX` = 12 the hold is off for 40 turns and one `zoneTolerated`-style notice event (new kind `zoneHoldEnded`, own AI-log mapping, not a `stuck` event) says "waited 12 turns for <zone> and it is still being laid: pushing through". Reset on floor change.
- Tooltips: `act.explore` and `act.leave_zone` descriptions gain a sentence on waiting for damaging zones to fade. New hits appear in the trace as the hold detail on the rule that produced it (`act.explore`).
- Codex and log: the hold line and the push-through notice; the `zoneHoldEnded` event gets a `logText` mapping and a case in `test/ui/logText.test.ts`, like `zoneTolerated`.

**Edge cases.** Party of several: each decides alone, holds are per adventurer; followers hold behind. The only route is through the patch and the owner keeps sowing: 12-decision cap then walk through (bounded, as today but with fewer step-ins). A foe adjacent or `cond.heading_out`: no hold. HP low: flee and potion rules sit above explore and still win. A zone laid on the waiting tile: `act.leave_zone` steps out one tile; the hold resumes next decision. Status-only zones (ETH-323): unchanged, tolerated after three step-outs. Possession: no decisions, nothing happens.

**Affected systems.** `src/sim/combat/zoneAi.ts` (helper, constants, filter; 362 lines now, so the hold goes in a new `zoneHold.ts` beside `zoneHunt.ts` to stay under the split line), `src/sim/ai/navigate.ts` (one flag on `followMap`) or the explore resolver, `src/sim/ai/types.ts` (`zoneDodge.hold`), `src/sim/events.ts` and `src/ui/` log text (one event kind), tooltips. Shared hot spots with ETH-322 are only `AiMemory` (a sub-field of `zoneDodge`, not a new top-level one) and the event list.

**Save impact.** One new optional sub-field of an optional field: unset in old saves and snapshots; no `STATE_VERSION` bump (ETH-323/ETH-320 precedent).

**Tests.** New `test/sim/zoneHold.test.ts` (fixed seed, hand-built corridor, as in `zoneDodge.test.ts`): fails before the fix (flip-flop, damage 5+ times, `stuck` fires); after: the actor holds outside, takes no damage, passes once the zone expires, no `stuck`. Also: a re-laid zone ends in a push-through with one `zoneHoldEnded` notice at 12 decisions; no hold with a foe adjacent, while heading out, or when already standing in the zone; a status-only zone is not held for; the hold counter resets on a floor change and after 30 quiet turns; invariants hold and the serialize round-trip keeps `zoneDodge.hold`; an out-of-sight zone is not read (no peeking).

**Expected T0.** No new rule line, so Old Delve hashes should be identical unless a run meets a live damaging zone on its route, in which case that run diverges (explained case by case; metrics shown; hash-only moves, if ETH-322's rule line merges first, are separated from behaviour moves). Underfold 20 seeds: the 6 Thornseed `act.leave_zone` stuck events drop to near zero, with no new cap or stuck seeds. The seed 14 cap of ETH-323 is a harness step-budget issue (ETH-166) and is out of scope.

**Size.** S holds (one helper file, one flag, one event kind, one test file).

## Questions for Nate
1. **How should the party get past a Thornseed patch?** (a) Hold outside until it fades, as specced (bounded, then walks through). (b) Only remember out-of-sight zone tiles (does not fix seed 7: the route is already penalized and still goes through). (c) Walk through above an HP threshold (breaks ETH-323 Q2). **Recommend (a).**
2. **What if the owner keeps sowing?** (a) After 12 held decisions walk through and say so once. (b) Hold until the zone is truly gone, however long. (c) Go for the owner (extend `act.hunt_zone_owner`). **Recommend (a):** a Thornsower has 2 sows, so the wait is short, and (b) risks a new stall while (c) walks through damage.
3. **Where may the hold apply?** (a) Exploration and stairs travel only; fights keep their own movement. (b) Every walking action, including chasing foes. **Recommend (a):** a chase should not stall because a foe stands behind a patch.
4. **Event for the give-up?** (a) A new `zoneHoldEnded` event with an AI-log line, outside the stuck counts (as `zoneTolerated`). (b) A plain `stuck` event. **Recommend (a).**

## Log
- 2026-12-16: Created from ETH-323's spec question 2 (Nate: only status-only zones are tolerated in ETH-323; the Thornseed stalls get their own item). Not placed in a wave.
- 2026-12-16: Placed in M5.5 Wave 8 as a third item (lane C) beside ETH-322 and ETH-324 (Nate). Peer-review priority: High.
- 2026-12-16: Started in M5.5 Wave 8 (branch `m55-wave-8`). Nate: standing go-ahead to merge once verified; at most two builders at a time.
- 2026-12-16: Cause found and spec written (Phase 1), waiting for Nate's answers. Seed 7 d16 trace: explore re-enters a live Thornseed patch on the only route (penalty already applied), so zone memory alone would not fix it; recommended fix is a bounded hold outside the zone until it fades.
- 2026-12-16: Nate answered: Q1 a (hold outside a damaging zone until it fades), Q2 a (walk through after 12 held decisions), Q3 a (explore and stairs-down travel only), Q4 a (new `zoneHoldEnded` event, outside the stuck counts). Phase 2 building.
- 2026-12-16: Built. `src/sim/combat/zoneHold.ts` (`zoneHold`, `noteHoldChoice`, `zoneHoldProblem`), called from `act.explore` and the stairs-down walk; `Resolved.zoneHold`/`Choice.zoneHold`, `AiMemory.zoneDodge.hold`, event `zoneHoldEnded` (AI log, no highlight, no chronicle moment), `core.aiMemory` invariant, tooltip text on `act.explore`/`act.leave_zone`, ARCHITECTURE zones paragraph, `test/sim/zoneHold.test.ts` (the corridor test fails without the explore hook: damage and a stuck event; passes with it) and a `logText` test. Two decisions made while building: (1) after the 12-decision give-up `harmfulZonesAt` stops reporting damaging zones for 40 turns (`walksThroughZones`), otherwise `act.leave_zone` would step straight back out and undo the push-through; (2) `checkProgress` treats a decision that is waiting for a zone as idle, since 12 waits would otherwise trip the 10-turn stuck rule. No new baseline rule line, no `STATE_VERSION` bump. `npm run check` green (headless and runSummary tests time out under full-suite load and pass alone).
- 2026-12-16: Measured vs 026636c. **T0 Old Delve, 20 seeds:** every metric identical and all 20 state hashes identical (no rule line, and no Old Delve run met a live damaging zone on its route). **Underfold, 20 seeds:** `act.leave_zone` stuck events 6 -> 0; stuck events 93 -> 83; wins 18/20 (same), wipes 1 (same); 492 hold decisions in 17 of 20 seeds (most in seeds 7 and 18) and 3 give-ups (seeds 2, 3 and 6). The one turn cap moved from seed 14 (now a victory) to seed 13 (floor 22 of 25, 26485 turns, 28 holds and no give-up in it, so a slower divergent run against the harness step budget, the ETH-166 issue noted in ETH-323, not a zone loop).
- 2026-12-16: Review follow-ups (Opus). (1) The give-up no longer ignores every damaging zone: `walksThroughZone` skips only zones with the same owner and source as the one the wait gave up on (a re-sown patch of that Thornsower counts as the same zone, since it is the same ability from the same foe), for at most 40 turns; any other owner's or ability's damaging zone still triggers `act.leave_zone` (test added). (2) Seed 13 cap classified: with the hold switched off the seed is a base-like victory (20968 turns, 25/25); with it on, floors 1-17 are identical to base, the first hold on d18 (turn 11887) shifts the RNG, and d19 then takes 10395 turns (base 1076) in an `act.flee` / `act.rush_caster` oscillation against a hexspitting barbed harpooner (4724 flee and 3839 rush_caster decisions in turns 11900-22300, 0 holds in that window, no hold/leave_zone or hold/explore pairs, the stuck detector never fired on it). So it is divergent luck exposing an existing flee/rush loop (ETH-189/ETH-320 family), not hold time and not the idle treatment of holds. Suggest a new `idea` item for the flee/rush_caster oscillation. Re-measured: T0 Old Delve 20 seeds identical (all hashes); Underfold 20 seeds `act.leave_zone` stuck 0, stuck events 93 -> 82, wins 18/20 and wipes 1 as base, cap on seed 13 as above.
- 2026-12-16: Review round 2 (Opus), fixes: (1) a give-up now covers every zone on the blocked tile at once (`hold.through`, owner and ability pairs) and is never overwritten; holding for one zone no longer wipes the give-up for another, and standing in a zone it gave up on no longer turns the hold off for a different one. (2) The hold count is keyed to the blocked zone ids: a different or new zone, a floor change or 30 quiet turns restarts it, and the event text says "Waited 12 times". Consequence: a patch re-laid after fading is a new zone with a fresh count, so only a patch re-laid while still up reaches the cap; a Thornsower that re-sows after each fade is bounded by its finite MP (2 sows), not by the cap. (3) An ally queued behind a holder (`zoneHoldAhead`) is not stuck. (5) `swap` into a damaging zone is held too. (6) Tooltips say "12 waits"; `act.descend` has the hold sentence. (7) `cond.floor_overstayed` and ETH-322's `act.floor_net` walk via `act.descend`, so they wait at patches too, deliberately, bounded by the give-up. (8) Tests for the stairs-down hook, standing in a zone, a zone off the next tile (an adjacent tile is always in sight, so a true out-of-sight zone cannot be the next step), counts, two owners and a queued ally. The merge of ETH-322 and the `idle` change (item 4) follow.
