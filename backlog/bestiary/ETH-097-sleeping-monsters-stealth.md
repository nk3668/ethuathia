---
id: ETH-097
title: Sleeping monsters and stealth
type: feature
status: done
priority: P3
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-040]
created: 2026-11-18
updated: 2026-12-09
---

## Summary
Some monsters start asleep. Finesse and the party's tactics decide whether the party sneaks past or strikes first.

## Why
Idea accepted in Nate's interview answers (2026-11-18).

## Acceptance criteria
- [x] Sleep state and wake checks
- [x] A stealth roll based on Finesse
- [x] Tactic choice: sneak (Light-footed habit) or ambush (Ambusher habit), as named habits any adventurer can take

## Spec

### Design
- **Sleep state.** `MonsterPart.asleep?: true` (plus the existing `groupId`). Set at generation by a new step after `populateEncounters`, using its own seeded stream (`sleep/<floor>`, not the shared floor RNG), so chance 0 leaves every spawn and every other roll identical (T0). Candidates: room-encounter groups only (not patrols, not OOD, not uniques or mini-bosses, not defs flagged `restless`). A whole group sleeps together. Chance is a dungeon/stratum param (`sleepChance`, 0 switches it off).
- **Sleepers do nothing.** A rule `cond.asleep -> act.sleep` is put first in the monster rule list by `withGroupAiRules`, so a sleeper takes no action and the trace says "asleep". It is not a visible threat (`visibleThreats` skips it), so the baseline ignores it unless it blocks the way or is a contract or bounty target.
- **Wake checks** (new `src/sim/combat/sleep.ts`, run from `updateMonsterTurnState` at the sleeper's turn start, using the `combat` RNG stream only when a sleeper has a party member within range):
  - *Proximity:* each party member within `SLEEP_WAKE_RADIUS` (6) rolls: wake chance = base by distance (adjacent 40%, falling to 5% at the edge) minus that member's `stealth`, floored at 2%.
  - *Noise:* a strike or ability within `NOISE_RADIUS` (8) of a sleeper on the same floor gives it a wake roll at a flat 35% before stealth. Damage to a sleeper always wakes it.
  - *Allies waking:* a monster that wakes wakes its whole group (reuses `broadcastAlert`, which now also clears `asleep`); a sleeper hearing a packmate woken or hit wakes.
- **Stealth roll.** New stat `stealth`, fed by Finesse (`perPoint 3`, like `flee` and `disarm`), shown in the stat tooltip. Armor does not matter yet.
- **Tactics** (named habits, never class-specific, in `src/content/tacticsHabits.ts`; exclusive pair):
  - *Ambusher* (the one CLAUDE.md names): with a visible sleeper in reach and nothing awake in sight, walks up to it and strikes first. The opening strike on a sleeper always hits and does x2 damage, once per sleeper; the log says so.
  - *Light-footed* (the sneak choice): +`LIGHT_FOOTED_STEALTH` stealth for that adventurer, and its path steers around tiles within 2 of a known sleeper when another route exists.
  - Both are unlocked by one new Library node in the habits row (cost tuned against neighbours); neutral with no sleeper in sight (trace says so). The default without either habit: walks past, rolls its Finesse stealth, fights if the sleeper wakes. Stances are unchanged.
- **Retreat stays the player's call:** nothing here reads or sets the retreat flag.
- **Content/UI text:** Codex monster entries get a "sleeps" line once one has been seen asleep; habit descriptions and hints; stealth stat tooltip; map glyph gets a `z` overlay for sleepers; new events `monsterWoke` (cause: noise, proximity, damage, ally) and `ambushStrike` with log lines; the trace names the habit.

### Files to touch
`src/sim/combat/{monsters,groupAi,encounters}.ts`, new `src/sim/combat/sleep.ts` (+ habit rules `cond.sleeper_target`, `act.ambush`, `act.avoid_sleeper`), `src/sim/combat/strike.ts` (opening strike, noise hook), `src/sim/stats/{attributes,statIds}.ts`, `src/sim/events.ts` and `src/ui/shell/logText/combat.ts`, `src/content/{tacticsHabits,monsters,dungeons,strata}.ts`, `src/content/town/library.ts`, `src/sim/run/codex.ts`, map glyph overlay in `src/ui`, `src/sim/migrate.ts`, invariant `combat.sleep` (asleep only on monsters, never with an alert), contract and property guards in `docs/ARCHITECTURE.md` section 11.6 (new event kinds, new rule ids), `docs/design/m5-foes.html` if it mentions sleep.

### Tests
Fixed seed, hand-built maps: sleeper stays asleep at range 10; wake odds fall with stealth (many seeded rolls, Finesse 5 vs 15); noise wakes; damage wakes and its group wakes; Ambusher walks up and the opening strike hits x2 once; Light-footed routes around a sleeper; no-habit party ignores a sleeper off its path and fights a blocker; habits exclusive; neutral traces; generation with `sleepChance` 0 produces identical state to main (T0); save round trip and migration from 52; invariant; the existing codex, tooltip and contract guards.

### Save / STATE_VERSION
Additive optional field plus a changed monster rule list: bump `STATE_VERSION` 52 -> 53 with a migration that refreshes living monsters' rules (the ETH-042 helper) and leaves them awake. Rebase rule applies if main moves first.

### T0 / smoke plan
`npm run sim -- --seeds 20` with `sleepChance` forced to 0 must match the pre-change report exactly. Then a short smoke run (about 10 seeds) with it on to check runs still end, nobody stalls on a sleeper, and wakes are logged. No T1+ balance work (it belongs to the ETH-166 capstone); the default `sleepChance` is a first guess.

## Questions
1. **Does the no-habit party attack sleepers?** Recommend no: the baseline ignores a sleeper unless it blocks the way or is a contract or bounty target, and Reckless/Plunder stay unchanged. Ambusher is then the only opt-in aggression and Light-footed the only opt-in caution.
2. **Which monsters sleep?** Recommend room-encounter groups only, about 25% of them (a per-dungeon `sleepChance`), whole group together, never patrols, OOD spawns, uniques or mini-bosses (so ETH-041/ETH-052 bosses stay awake), plus a `restless` def flag for things that shouldn't sleep (constructs, some undead).
3. **Ambush payoff.** Recommend the opening strike always hits for x2 damage, once per sleeper. Alternative: x3 with no auto-hit. Which feels right for the first pass?
4. **Tactic shape.** Recommend two exclusive habits (Ambusher and Light-footed) behind one Library node, rather than a new party-level stance, so it fits the habit-slot economy and stays per adventurer. Should they instead be two separate Library nodes (a pick-one-of-two tier)?

### Answers (Nate, 2026-12-09)
All four recommendations approved: (1) the baseline leaves sleepers alone unless they block the path or are a contract or bounty target; (2) whole room groups sleep, about 25% via a per-dungeon `sleepChance`, with the stated exclusions plus a `restless` flag (never uniques or mini-bosses: `handPlaced` defs and the stratum mini-boss hook run after `populateEncounters`, so they are never candidates); (3) the opening strike auto-hits for x2 damage, once per sleeper; (4) Ambusher and Light-footed are an exclusive habit pair behind one Library node.

### As built
- Library node *Nightwatch Notes* sits in a new row 7 (tier 7, column 1) because rows 4 to 6 are full; the tree has 18 nodes. Light-footed is a habit parameter (`stealthBonus` 25) read by the wake roll and the route penalty.
- Nate decided (2026-12-09): the always-hit x2 applies to ANY blow on a sleeper (it cannot dodge), whether Ambusher walked up to it, a contract target or it blocked the way; Ambusher is what makes the party seek sleepers out.
- `monsterWoke` is only emitted for a monster the party has sighted, so a wake out of sight reveals nothing.
- `restless: true` on the three construct defs. `DEFAULT_SLEEP_CHANCE` 0.25 is a first guess for ETH-166.
- `stealth` is a new skill stat (Finesse x3, shown in the Stats tooltip). `STATE_VERSION` 53, a no-op migration.
- New baseline row (`cond.sleeper_target -> act.ambush`) shifts later baseline rule indices by one, which is why saved states differ from main in the T0 hash comparison.
- T0: `--seeds 20 --compare m5-wave-5` with `DEFAULT_SLEEP_CHANCE` 0 gives identical metrics and spawn counts; state hashes differ only through the version number and the baseline row index (with both undone, all 20 hashes match). Smoke (sleeping on, 20 seeds): 20 of 20 reached the bottom, win rate 100%, spawn counts unchanged, stuck events 5 (was 6), kills -0.7%, turns per floor -0.3%.

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-24: Moved from M4 to M5 in the backlog reorganization by theme.
- 2026-12-09: Started (branch eth-097-sleeping-monsters from m5-wave-5). Spec and questions added; waiting for review before building.
- 2026-12-09: Nate approved the four recommendations. Built: sleep state, wake checks, stealth stat, Ambusher and Light-footed habits, Nightwatch Notes node, log, Codex and map text, tests, docs. `npm run check`, T0 and smoke done; waiting for review before the PR.
- 2026-12-09: Rebased onto m5-wave-5 after ETH-041; groupMaySleep also skips unique defs (test on real boss floors). Log and Codex text checked against the unique wording.
- 2026-12-09: Merged into m5-wave-5 (PR #216). Done.
