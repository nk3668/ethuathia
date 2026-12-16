---
id: ETH-320
title: Break the flee and rush loop against a faster ranged kiter
type: bug
status: done
priority: P1
milestone: M5.5
epic: adventurer-ai
size: M
depends_on: []
created: 2026-12-15
updated: 2026-12-16
---

## Summary
A party can spend 14,000 turns on one floor running from a single elite swarm that is faster than it and keeps range. Break that loop so the party either fights the kiter or moves on.

## Why
This was found in the Underfold smoke for ETH-315 (Wave 4, 20 seeds against 9751d5f). Turn-cap runs went from 1 to 3. Both new ones are this loop:
- **Seed 10**, Fathoms floor 17, turns 11424 to 25638: an elite Cinder-gnats swarm with Swift and Hexspitting.
- **Seed 3**, Grove floor 13, turns 6733 to 21412: an elite Pollen-mites swarm with the same two templates.

In both, the party keeps flipping between flee and `rush_caster`:
- Flee ends only at 60% HP or after 12 calm turns.
- The kiter's hex and burn keep the party's HP below 60%.
- The kiter is faster than the party, so the party can neither catch it nor shake it.
- No kills happen, and stuck detection does not fire.

This is the "readable, competent baseline" of CLAUDE.md §5.3, and the stalemate class from M4. The Deepkin and Grove content only made fast swarms more common. Seed 3 still loops with every Deepkin removed.

## Acceptance criteria
- [x] On a fixed-seed hand-built map, a party faced with a faster, range-keeping hexer stops the flee/rush alternation within a bounded number of turns, and fights or leaves.
- [x] Underfold seeds 3 and 10 (as of the ETH-315 merge) no longer hit the turn cap on these floors.
- [x] A long flee/rush alternation with no kills shows up in stuck detection or the trace.
- [x] T0: if the Old Delve changes, the change is explained (an AI change may move hashes; get Nate's OK). (T0 was identical: all 20 Old Delve hashes unchanged, no spawn change, so nothing to explain)

## Notes
Options (the spec picks one):
- After N turns of fleeing from a kiter it can't shake, flee gives up and the party fights it.
- Hysteresis between flee and `rush_caster`.
- Count a long flee/rush alternation with no kills as stuck.
- Content guard (separate call for Nate): keep Hexspitting off swarms by giving the template a `families` list (`src/content/monsterTemplates.ts`). A swarm is a pack sharing a tile, so kiting doesn't suit it. This changes Old Delve spawns, so T0 is not identical.
- Weaker stopgaps: drop Swift from swarms, or lower the Cinder-gnats' base speed of 115.

Diagnosis scripts (scratch, not committed) were run by the ETH-315 builder on 2026-12-15.

## Spec

Status: drafted 2026-12-16 (Phase 1), waiting for Nate. Peer-review priority: **Medium** (AI-engine rule change in the flee path, one new optional memory field, no content change; the risk is that it moves Old Delve hashes and the wipe rate).

### Diagnosis (reproduced on the branch tip, ef3cb60)
Both seeds reproduce (`npm run sim -- --seeds 1 --from 3 --dungeon underfold`: seed 3 hits the 25000-turn cap on floor 17 at 92.6%, as the 20-seed smoke said; the item's "floor 13" is depth label `d13`, where the loop runs from turn 6733 to 21412). The harness party is one Vanguard (Bulwark), so "the party" is a lone adventurer. Scratch scripts traced the member's intent every turn and the kiter's position.

**What the kiter is.** One elite Pollen-mites (seed 3, entity 725, 18 HP) or two Cinder-gnats (seed 10, 20 HP each) carrying `template.swift` (speed x1.3, about 143 against the party's 100) and `template.hexspitting` (role `caster`: `act.cast_bolt` at range, `act.fall_back` from anyone adjacent). Nothing in the party ever lands a blow on it (HP 18 for all 14,000 turns on seed 3; seed 10's kiters sit at full HP from turn 11424 to 25638).

**The loop, in steps:**
1. The hex chips the hero below `BASELINE_FLEE_PERCENT` (35%), so `updateThreatMemory` starts a flight (`fleeing` latched). It ends only at 60% HP or after 12 turns with no threat seen (`FLEE_CALM_TURNS`). The kiter is always in sight, so only HP can end it; Second Wind and potions get it there.
2. During the flight `act.flee` returns null on many turns (no escape step that leaves nothing adjacent, or the step is blocked). The next baseline rule that fires is `cond.in_bolt_range -> act.rush_caster`, so the trace alternates flee, rush, flee, rush turn by turn while HP is between 35% and 60%. In turns 6733 to 9500 of seed 3: 1,716 flee turns, 797 rush turns, 92 attacks (all on other mites; 235 kills overall, none the kiter).
3. At 60% HP the flight releases. The hero rushes the kiter down a straight corridor (x 53 to 97, y 23). The kiter is faster, so each time the hero closes to adjacent the kiter steps away and bolts; no attack lands. HP falls under 35% over about 100 turns and the cycle restarts. One cycle is about 1,500 turns.
4. **Stuck detection is blind to it.** `checkProgress` sees the position changing. `checkFleeCycle` needs 3 flights within `FLEE_CYCLE_WINDOW` (150 turns) of each other, but flights here are about 1,500 turns apart, and recovering to 60% deletes the cycle anyway (`updateThreatMemory`). Stuck fired 3 times on seed 3, none about the chase.
5. **The floor-turn safety net is defeated.** `cond.floor_overstayed -> act.descend` sits below `cond.fleeing -> act.flee` and `cond.in_bolt_range -> act.rush_caster` in `BASELINE_RULES`, and one of those fires every turn while the kiter is in sight, so the 1,000-turn floor cap never takes the party down. That is why it is 14,000 turns, not 1,000.
6. Seed 3 ended only by luck: at about turn 20915 a rush drove the kiter into the dead end at x=97, it could not fall back, and the hero killed it. Seed 10 never got that luck (two kiters, wider ground).

Root cause: two rules (flee, rush) each assume the other resolves the situation, against a foe that is faster and keeps range, so neither a flight nor a chase can end by itself, and nothing above them can break the tie.

### Chosen fix: a flight that cannot shake its pursuer gives up
This is the first option in Notes ("flee gives up after N turns vs an unshakeable faster kiter, and the party fights"). It is measured from what happened, not from names, so it fits §5.2 (options name tags, never a class or monster) and needs no content edit.

- **Futile flight.** While `memory.fleeing` is set, each decision where a visible threat is faster than the actor (`statValue(..., 'speed')`) and has the actor within its offence reach (`castersInRange` in `src/sim/combat/roles.ts`, the test `cond.in_bolt_range` uses) adds 1 to `fleeing.chased` (new optional field). At `FLEE_FUTILE_TURNS` (24) the flight gives up: `fleeing` is cleared and `memory.futile = { foes: [ids of the chasers], until: state.turn + FLEE_FUTILE_MEMORY }` (400) is set. A real escape (out of its reach or sight) resets the count. 24 turns is long against the 1,500-turn cycle and short enough to cost little HP.
- **While futile.** A new helper `fleeThreats(state, actor)` (in `src/sim/combat/threat.ts`) is `visibleThreats` minus the futile foes while `until` has not passed. `updateThreatMemory`'s flight start and `act.flee`'s enemy list use it, so a futile kiter neither starts nor holds a flight. The hero then fights as the baseline already does: `act.attack_adjacent`, abilities, potions, and `act.rush_caster` as a committed chase with no flee turns mixed in (a dead end ends it, as on seed 3 at turn 20915). Other threats still trigger flight as normal.
- **No separate hysteresis** is needed once flee ignores the kiter, so `act.rush_caster` and the rule order do not change.
- **Stuck detection / trace.** `checkFutileFlee(ctx, emit)` in `src/sim/ai/engine.ts` (beside `checkFleeCycle`) emits one `stuck` event per give-up: "Ran from the swift hexspitting pollen-mites for 24 turns and it stayed in range (it is faster). Can't outrun it: standing to fight it (Rush the caster) for up to 400 turns." That meets the acceptance line "shows up in stuck detection or the trace". `act.flee` also returns a `skipped` note ("ignoring X: can't outrun it") so the trace of the rule shows why.
- **Expiry.** After 400 turns `futile` expires. If HP is under 35% and the foe is still there, a new flight starts and gives up again after 24 turns, so the worst case is a short flight every 400 turns, not 1,500 turns of alternation.
- **Not touched:** flee thresholds (35/60/12), `FLEE_CYCLE_*`, `act.rush_caster`, `BASELINE_RULES` order, `floor_overstayed`'s position (Q2), and every content file (ETH-252 and ETH-137 own `src/content/` this wave; the Hexspitting `families` guard is Nate's separate call, Q3).

### Readability
The give-up is a `stuck` event, shown in the log's AI tab with rule and detail. `fleeThreats` hides the foe from flight only, so the party card still lists it as a threat and the intent line reads "Rush the caster: rushing the swift hexspitting pollen-mites". Tooltip text: extend the `cond.fleeing` and `act.flee` descriptions with "unless the pursuer is faster and still has you in range after N turns: running can't help then, so the adventurer stands and fights it" (N from `FLEE_FUTILE_TURNS`). New constants go in `src/sim/combat/fleeConfig.ts`. No new Codex entry (no new content kind), no new condition or action ids.

### Files touched
- `src/sim/combat/fleeConfig.ts`: `FLEE_FUTILE_TURNS`, `FLEE_FUTILE_MEMORY`.
- `src/sim/ai/types.ts`: `fleeing.chased?: number`, `AiMemory.futile?: { foes: number[]; until: number }` (both optional).
- `src/sim/combat/threat.ts`: `fleeThreats`, the count and give-up in `updateThreatMemory`, flight start uses `fleeThreats`.
- `src/sim/combat/rules.ts`: `act.flee` and `cond.fleeing` use `fleeThreats`; descriptions.
- `src/sim/ai/engine.ts`: `checkFutileFlee` and its call; invariant check for `chased` and `futile`.
- `src/sim/ai/index.ts` / `src/sim/index.ts`: export the constants for tests.
- `test/sim/fleeKiter.test.ts` (new); `docs/ARCHITECTURE.md` flee paragraph (one sentence); this item's Log and `backlog/INDEX.md` status when done.
- No change to `src/content/`, `src/meta/`, `src/ui/`, or saves.

### State version
The new fields are optional and absent until used, like `fleeCycle` and `boxedIn`. I have not bumped `STATE_VERSION` (58) and plan not to; see Q4.

### Tests
New `test/sim/fleeKiter.test.ts`, fixed seed, hand-built floor (pattern from `test/sim/fleeCycle.test.ts`, `withoutClassAbilities()`):
1. **Stops alternating.** A long straight hall (about 60 wide) with a dead end at the east, a hurt hero (20% HP) at the west and `monster.pollen_mites` spawned east of it with overlay `{ templates: ['template.swift', 'template.hexspitting'] }`. Step a bounded number of turns (about 400). Assert: the count of flee/rush intent flips stays under a bound (before the fix it is in the hundreds); exactly one give-up `stuck` event naming the kiter; `memory.futile` names it; and by the end the kiter is dead (cornered) or the hero is not on `act.flee`.
2. **Old behaviour kept.** A slower ranged foe (the Tarn-spitter setup of `fleeCycle.test.ts`) never sets `futile`; that suite stays green unchanged.
3. **Reset.** A kiter that loses the hero (no line of sight) resets `chased`.
4. **Other threats still count.** With a futile kiter plus a melee monster adjacent at 10% HP, the hero still flees the melee one.
5. `checkInvariants` accepts the new fields and flags a negative `chased`.

### Verification plan
- `npm run check` before calling it done.
- **T0 identity (Old Delve, `npm run sim -- --seeds 20 --compare m55-wave-5`).** Prediction: most or all 20 identical, because the new path needs a flight that lasts 24 decisions while a faster, ranged threat keeps the hero in reach, and Old Delve casters are speed 100 or less except a rare elite Swift Hexspitting one. If any hash moves I report which seed, floor and turn the give-up fired, and the change in depth, turns and deaths, for Nate to OK (this is an AI change). No unexplained diff.
- **Underfold 20-seed smoke vs ef3cb60** (`--dungeon underfold --seeds 20`, modest `--jobs`, shared machine). Pass: seeds 3 and 10 no longer hit the cap on d13 and d17; turn-cap runs 3 -> at most the baseline 1 (seed 6, an older issue); no new stuck or turn-cap seeds; wipes not up by more than 1 seed, with any new wipe cause named. More wipes by Swift Hexspitting elites is the cost of "fight instead of run" and would trigger Q1's fallback.
- T1 to T3 suites are not run here (they wait for the M5.5 balance capstone, ETH-166).

## Questions
Answered by Nate 2026-12-16: Q1 (a) fight the kiter (report any hexer-caused extra wipes; (c) only if asked), Q2 (a) leave `floor_overstayed` where it is, Q3 (a) no Hexspitting content guard here, Q4 (a) no `STATE_VERSION` bump (new fields optional; old saves and snapshots load without them).

1. **Fight or leave once the flight is futile?** (a) Fight: stand and chase (the plan above; smallest change; the kiter dies when cornered, but a lone Vanguard in open rooms may lose HP chasing). (b) Leave: once futile, if the stairs down are known, descend (the kiter does not follow unless adjacent), else fight; needs the descend rule ahead of rush for futile kiters, a bigger change. (c) Both: fight, but once `floor_overstayed` is true, leave. **Recommend (a) now, with (c) as the fallback if the Underfold smoke shows more wipes by hexers than the baseline.** I can prototype (c) in Phase 2 behind the same constants.
2. **Move `cond.floor_overstayed -> act.descend` above flee and rush?** It would make the 1,000-turn net work for any future loop like this, but it changes every run that reaches the cap and could march an adventurer away from an adjacent melee foe. (a) Leave as is (this item fixes the cause, not the net). (b) Move it above `act.rush_caster` only. (c) Move it above both. **Recommend (a), and file (b) as an `idea` item** (a safety net that only works with nothing in sight is a hole).
3. **Content guard (keep Hexspitting off swarms via `families`)?** Separate call, as the item says. (a) No: the kiter is also a legitimate elite on solo monsters and this fix covers it. (b) Yes: a `families` list on `template.hexspitting` excluding swarm families stops the seed 3 and 10 case at the source, but changes Old Delve and Underfold spawns (T0 not identical) and edits `src/content/monsterTemplates.ts`, outside this wave's lane. **Recommend (a) for this item;** if Nate wants (b) it is its own item after Wave 5.
4. **`STATE_VERSION` (58).** The new memory fields are optional and unset in existing saves, so I plan no bump and no migration (the path `fleeCycle` and `boxedIn` took). (a) No bump. (b) Bump to 59 with a no-op migration, to record that the AI changed. **Recommend (a); I will not bump without your OK.**

## Log
- 2026-12-15: Created from the ETH-315 smoke diagnosis (Wave 4). Milestone and wave are for Nate to place; ETH-166 should not run its suites with this open.
- 2026-12-16: Nate placed it in M5.5 Wave 5 as a third item (lane C, branch eth-320-kiter-chase-loop off m55-wave-5). Started; the spec picks the fix.
- 2026-12-16: Phase 1 done: reproduced seeds 3 and 10 on ef3cb60, wrote the Spec and Questions (futile-flight give-up). Waiting for Nate before building.
- 2026-12-16: Nate answered Q1 to Q4 with the recommendations (see Questions). Phase 2 built: `FLEE_FUTILE_TURNS` (24) and `FLEE_FUTILE_MEMORY` (400) in `fleeConfig.ts`; `fleeing.chased` and `AiMemory.futile` (optional) in `ai/types.ts`; `fleeThreats` and the give-up in `combat/threat.ts`; `act.flee` uses `fleeThreats` and says why it skips; one `stuck` event from `combat/futileFlee.ts` (called from `ai/engine.ts`, with the invariant); the revive effect clears `futile`; `test/sim/fleeKiter.test.ts`. Not touched: `flee_fear` (ETH-252), `floor_overstayed`, content.
- 2026-12-16: Review fixes: flight now ignores futile foes everywhere (`fleeThreats` for `lastSeen` and the chase count, new `fleeMarks` for `act.flee`'s marks and `isBoxedIn`), so a swarm with one futile kiter no longer restarts the flight or re-announces the give-up; the chase count fades by 2 per decision out of reach instead of resetting (shared across chasers, `foes` is whoever is in reach at the give-up: bounded and rare); the skip note lists the futile foes; the stuck event points at the flee rule and says "standing to fight it"; `reachesWithOffence` (monsterPowers) is shared by Rush the caster and flight. Tests extended (swarm case, after-give-up intents, flee-only Wickhound at 41% pinned HP). Check clean; T0 identical; Underfold smoke: caps 3 -> 1 (seed 6), 14 wins, 5 wipes, at most 1 give-up per run.
- 2026-12-16: Done. Verification: npm run check green (slow files pass alone under load); T0 Old Delve 20 seeds vs m55-wave-5 all hashes identical; Underfold 20 seeds vs m55-wave-5: turn-cap runs 3 -> 1 (seed 6, older), seeds 3 and 10 win, 14 wins and 5 wipes (none by hexers), at most 1 give-up stuck event per run. Orchestrator re-ran check (runSummary and soak passed alone) and T0 (20/20 identical, no spawn change).
