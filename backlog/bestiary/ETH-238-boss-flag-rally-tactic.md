---
id: ETH-238
title: A boss flag on mini-bosses and uniques, and a party tactic that groups up to take them on
type: feature
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-041, ETH-054, ETH-151]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
Mark mini-bosses and uniques with an explicit boss flag, and add a party tactic that makes the party
gather before it engages a boss (or another known tough foe) instead of trickling into the fight one
at a time.

## Why
Nate, 2026-12-09: the boss flag belongs in M5, with a tactic built around it so the party groups up
to tackle difficult foes. Today ETH-054's `cond.tough_foe_sighted` guesses at "known fights" from
Danger, templates, `handPlaced` and HP. A real flag makes that test exact and gives the tactics
something readable to key on. See `CLAUDE.md` §5.2 (tactics) and §6 (elites and mini-bosses).

## Acceptance criteria
- [x] Monster defs (or the unique / mini-boss placement from ETH-041) carry a boss flag, validated at
      load time, shown in the Codex and on hover.
- [x] `cond.tough_foe_sighted` (ETH-054) counts a boss as tough first, by the flag, before its other tests.
- [x] A new party tactic option (axis to settle in the spec: a formation, a stance or a habit) that,
      on sighting a boss, has the party hold back out of its reach, gather within a tight radius and then
      engage together. It names itself in the trace and log ("Rallying on Foreman Dunmarrow:
      waiting for Mira").
- [x] The gathering can't stall a run: it gives up after a turn limit, and never while an adventurer
      is already in melee or being shot.
- [x] Tooltip, Codex text and a log line for the tactic; sim tests on a hand-built map with a fixed seed.
- [x] T0 identity (20 seeds) with the option unused; smoke run with it on.

## Notes
- Open: which axis holds it. A formation option ("Rally on bosses") fits "how far the party may
  drift" best; a habit would make it per-adventurer, which doesn't fit a party-wide gather.
- Open: whether Library unlocks it or it is in the free starter set.
- Elites (ETH-052) may also count as "known tough foes" for the tactic; decide when ETH-052 lands.

## Spec

Written 2026-12-09, before any code. Nothing here is built yet.

### 1. The boss flag
- **Where it lives:** on the monster **def** (`MonsterDef.boss?: true` in `src/content/monsters.ts`), not on the placement. A boss is a kind of unique, so the def is the single source of truth; a placement-level flag would let a spawner create a "boss" with no def-level Codex text. The three stratum mini-bosses (`monster.gran_hollowmoss`, `monster.foreman_dunmarrow`, `monster.vigil_keeper`) get `boss: true`. Ethan (ETH-109) is a rare unique, not a boss: he has 2 HP and a rally on him would be silly.
- **Validation** (zod `refine`s in the monster kind, next to the existing unique rules): `boss` needs `unique`, and a `rare` unique can't be a boss. A content `check` adds the cross-rule: the set of defs with `boss` equals the set of monsters named by `StratumDef.miniBoss.monster`, so a mini-boss without the flag, or a flagged unique that no stratum places, fails `validateContent`. (A later boss source, such as a Slay-contract named foe, relaxes the second half by adding its own source.)
- **Sim helper:** `src/sim/combat/boss.ts` (small, no `domains.ts` import) exports `isBoss(foe)` (def lookup, false for non-monsters) and `isRallyFoe(state, foe)`, the one hook the tactic calls. Today `isRallyFoe` is `isBoss(foe)`. **ETH-052 hook:** elites become a one-line addition there (`|| isElite(foe)`). Recommendation: elites do **not** count. They appear on any floor and often, so rallying on each would keep stalling the party; revisit with ETH-052's numbers in hand.
- **Codex:** the monster entry gets a "Boss" row (Yes, with the stratum it guards) beside the existing unique line, and the basics-tier text says bosses are the major fights of a stratum and that a party using Rally on bosses gathers before taking one on. Hover: the map inspect and party-card sighting text add "Boss" to a boss's tooltip (same path as the existing unique name line). The existing mini-boss sighting log line is unchanged.
- **`cond.tough_foe_sighted`** (`src/sim/items/foodRules.ts`): `toughReason` tests `isBoss(foe)` first and returns `'a boss'`. Every boss is already tough via `handPlaced` ("a named foe"), so the condition's truth never changes, only the reason text. No decision changes, so T0 stays at 0 diffs.

### 2. The tactic
- **Axis: formation.** New option `tactic.rally`, named **Rally on bosses** (`src/content/tactics.ts`, constants in `src/content/formations.ts`). It carries Stick together's numbers (`leash` 8, `close` 3, so the party stays close as it always does) plus a new optional formation param `rally: 1`. A formation fits ("how the party moves as a group"); it is party-wide, so the gather has one anchor and no per-adventurer conflict; a habit would be per-adventurer. `tacticParamProblems` accepts `rally` (1, optional, formation only); the neutral-default check still requires the default formation to have no `rally`.
- **Cost: a Library unlock, not free.** Every non-default formation is a Library unlock, and a free option that visibly improves boss fights would undercut the Library. Proposed home: a grant on the existing tier II node **Campaign Ledgers** (`upgrade.campaign_ledgers`, which already unlocks Delve and Plunder), so there is no new node, no pacing change and no tree-shape change. The node's description gets one sentence. See Question 1.
- **Mechanism.** Formations carry parameters, not rows, and the baseline needs the behavior without the player writing rules, so it is one baseline rule pair: `cond.boss_rally` then `act.rally` (both in a new `src/sim/combat/rally.ts`), inserted in `BASELINE_RULES` right after `...ITEMS_BASELINE_PREFIGHT`. So eating the pre-fight meal still goes first, and fighting, shooting, fleeing, recovery and all own/stance rows stay above it. `act.rally` returns `{ option: 'tactic.rally' }`, so the trace credits the option. With any other formation both are null, so the baseline plays as it always has.

### 3. Exact gather behavior
Constants (`formations.ts`, first guesses, tuned in the M5 balance capstone): `RALLY_STANDOFF` 7 (Chebyshev tiles to stay beyond the boss), `RALLY_RADIUS` 3 (gather radius around the rally point), `RALLY_GIVE_UP_TURNS` 40.
- **Triggers** (`cond.boss_rally`): the actor's formation has `rally`; the party isn't heading out and the actor isn't fleeing; an awake living boss on the floor is visible to the actor or to any living party member on the floor (one scout's sighting rallies everyone), or a rally on it is already latched; and that boss's rally isn't already resolved (`memory.rally.done`).
- **Rally point:** the reachable known tile nearest the party's lead with distance to the boss of at least `RALLY_STANDOFF` (one Dijkstra from the lead on the existing `aiPathGrid`, boss-adjacent tiles excluded). Deterministic, no RNG.
- **Each member's turn** (`act.rally`): if closer than `RALLY_STANDOFF` to the boss, or farther than `RALLY_RADIUS` from the point, walk to the point (`followMap`, same pathing as `act.regroup`); otherwise wait. Wait text in the trace: `Rally on bosses: waiting for Mira (2 of 4 gathered), 9 tiles from Foreman Dunmarrow`. The first decision of a rally also logs once: **"Rallying on Foreman Dunmarrow: waiting for Mira"** (names the first member still out of place).
- **Engage:** once every living, non-possessed member on the floor is within `RALLY_RADIUS` of the point (members who can't path to it, are on another floor, or are possessed don't count), the rally is **resolved**: `memory.rally.done = boss id`, the rule stops firing, and one log line says "The party is gathered: taking on Foreman Dunmarrow together." After that the baseline plays on with the party already within `close` of each other.
- **Give up:** `memory.rally.since` is set on the first rally decision. At `RALLY_GIVE_UP_TURNS` it resolves anyway: "Rally on Foreman Dunmarrow gave up after 40 turns: engaging with whoever is here." 40 is below the engine's `WAIT_STUCK_TURNS` (50), so the rally ends itself before stuck detection has to drop it (a test pins `RALLY_GIVE_UP_TURNS < WAIT_STUCK_TURNS`).
- **Never while in danger:** `cond.boss_rally` is false, and a latched rally is resolved as "called off", if any living party member on the floor is adjacent to an awake hostile or lost HP since the rally's last decision (shot, bolted, poisoned). Log: "Rally on Foreman Dunmarrow called off: Bram is under attack." Per-member HP is kept in `memory.rally.hp`.
- **Sleeping monsters (ETH-097):** bosses and their guard never sleep (`isBossGroup`, handPlaced), so a boss is never a sleeping rally target. Other sleepers don't trigger it. Waiting makes no noise, and the walk to the point uses the same path grid and sleeper skirting as the baseline, so a rally neither wakes nor ignores sleepers any differently than `act.regroup`.
- **Fall back / retreat:** the stance's rows sit above the baseline, and `cond.boss_rally` checks heading-out, so Fall back (or a manual retreat) wins at once and the rally is never evaluated again. Fleeing also beats it. No adventurer's AI starts a retreat for this: the rally can only wait or end.
- **Possession:** a possessed adventurer doesn't run the engine, so they never rally; they are excluded from "who the party waits for" and their position doesn't hold the party up. Releasing hands the actor back to the same latched state (the point and `since` live in AI memory). Player-driven moves never trigger the call-off (only damage and adjacency do).
- **Floor change / boss death:** `memory.rally` is cleared when the actor changes floor or the boss dies.

### 4. Save compatibility
No new required state. The rally keeps `AiMemory.rally?: { boss: EntityId; since: number; hp: Record<number, number>; point?: Pos; done?: EntityId }`, an **optional** field that old saves simply lack, and a `core.aiMemory` invariant clause checks its shape. **No `STATE_VERSION` bump is needed (it stays 53);** ETH-052 is free to take 54. If the migration round-trip test disagrees, I will stop and ask before bumping. The new formation id is plain content: a save or loadout that never named it is unaffected, and a removed id already falls back with a trace note.
New event `bossRally` (`phase: 'gather' | 'engaged' | 'gaveUp' | 'calledOff'`, actor, boss, detail) with log text in `src/ui/shell/logText/`, and the ARCHITECTURE §11.6 event/log guards extended.

### 5. Tests (fixed seed, hand-built maps, `test/sim/`)
1. Boss flag: validation (needs unique; not on a rare; stratum set equals boss set), `isBoss` / `isRallyFoe`, Codex row text.
2. `cond.tough_foe_sighted` reason is `'a boss'` for a flagged unique; truth unchanged for the existing cases.
3. Gather: three adventurers in a hand-built corridor and room with Foreman Dunmarrow guarding. With Rally on bosses, early arrivals stop at the stand-off, the late one walks up, and all engage only once within radius. With Stick together they trickle in as they do today (control).
4. Give-up at 40 turns when a member is walled off, and `RALLY_GIVE_UP_TURNS < WAIT_STUCK_TURNS`.
5. Called off by an adjacent hostile and by a bolt hit (HP loss); never starts while someone is in melee.
6. Fall back stance and fleeing win over the rally; heading out ends it.
7. A possessed member is not waited on; release resumes.
8. A sleeping room group on the path doesn't wake from a rally any more than from `act.regroup`.
9. Option content: formation param check accepts `rally` and rejects it on the default; the Library node grants it; the trace names "Rally on bosses".

### 6. Verification plan
- `npm run check` green.
- **T0, 20 seeds, option unused**, against base (`npm run sim -- --seeds 20 --compare origin/m5-wave-6`): expect 0 hash diffs. The flag only changes a reason string, the new baseline rule is null without the formation, and the new optional memory field is absent unless a rally starts.
- **Smoke, option on:** a short harness run (about 5 seeds, party picks `tactic.rally`) that must finish with no invariant failures or stuck loops, and reports how many rallies ended `engaged`, `gaveUp` and `calledOff`. No balance claims (T1 to T3 wait for the capstone).
- Retreat rule honored: nothing in the rally ends or starts a retreat; it only waits or gives up.

### Coordination with ETH-052
ETH-052 (parallel) adds elites. This item touches `monsters.ts` (one field and refines), `tactics.ts`, `formations.ts`, `BASELINE_RULES` (one pair after PREFIGHT), `foodRules.ts`, `AiMemory`, events and one Library node. ETH-052 should overlap only on the events and `AiMemory` unions and `monsters.ts`, so expect import-line conflicts at most. Elites are a one-line hook in `isRallyFoe`.

## Questions
1. **Library unlock or free?** Recommend a Library unlock via a new grant on the existing tier II node Campaign Ledgers (no new node, no pacing change). Alternative: a free starter option, which I advise against.
2. **One log line per phase, or the AI trace only?** Recommend a new `bossRally` event with four short log lines (gather, engaged, gave up, called off) plus the per-turn trace while waiting; the alternative is the trace only, which floods the AI log while waiting.
3. **Numbers:** stand-off 7, gather radius 3, give-up 40 turns. Recommend these as first guesses, tuned in the M5 capstone. Any strong view on the give-up length?
4. **Elites:** recommend they do not count for the rally (see above). Decide when ETH-052 lands, or never?

## Log
- 2026-12-09: Created from the ETH-054 follow-ups (Nate: do it in M5, with a group-up tactic).
- 2026-12-09: In progress. Spec written (Phase 1); waiting for review before any code.
- 2026-12-09: Nate's answers: Library unlock via Campaign Ledgers; a `bossRally` event with four log lines; numbers 7 / 3 / 40 kept; elites DO count ("bosses and elites"). `isRallyFoe` = `isBoss || isElite`, where `isElite` is "carries at least one template" (one helper in `src/sim/combat/boss.ts`, for ETH-052's elite tier to refine; it may become tier 2 and up only).
- 2026-12-09: Built. Changes from the spec: (1) the rally rule is an extra baseline rule that `rulesOf` yields (after the pre-fight meal, index `BASELINE_RULES.length`) only for an adventurer whose formation rallies, because inserting it into `BASELINE_RULES` shifted every later rule index and so changed every run's state hash though behavior was identical; (2) `toughReason` checks the boss flag first but keeps the text "a named foe", because the reason text is stored in AI memory and hashed; (3) a rally never starts for a party of one, under the Fall back stance, or on a foe it already rallied on; (4) the whole state lives in `AiMemory.rally` (optional), updated by `updateRally` from the engine, so the rule pair only reads it. No `STATE_VERSION` bump (53).
- 2026-12-09: Elites stay from stalling a run by the 40-turn give-up (below the 50-turn stuck rule), the call-off on any adjacent hostile or HP loss, and one rally per foe. Smoke (8 seeds, party of 3, option on, `m5-wave-6` plus this change): 8 of 8 victories, no invariant problems; across the seeds 117 rallies started: 11 engaged, 9 gave up, 95 called off (elites mostly come at the party, so most rallies end at once). Stuck detections 2 versus 4 without the option. T0 (20 seeds, option unused) against `m5-wave-6`: all 20 state hashes identical.
- 2026-12-09: Nate decided only tier 2 and up elites (and bosses) trigger the rally. ETH-052 refines `isElite` / `isRallyFoe` in `src/sim/combat/boss.ts` with its elite tier when it rebases onto this branch; ETH-238 leaves them as "carries a template".
- 2026-12-09: Done. PR #221 merged into `m5-wave-6` (5b8a4e9).
