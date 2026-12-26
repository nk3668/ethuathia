---
id: ETH-026
title: Slay-named-foe contract
type: feature
status: done
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-041, ETH-114]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
A contract to find and kill a named unique on a specific floor.

## Why
A combat-focused goal with a memorable target. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [x] Three contracts name their foe and its stratum on Prepare; each is offered only once the Codex has seen that stratum
- [x] With the contract taken, the foe and its guard stand on exactly one floor of that stratum, never the last; without it they never appear
- [x] The foe’s death completes the contract for good, with a log line and a run-summary entry
- [x] The party goes for the foe once it is seen, and Delve does not skip the floors it could be on; no adventurer retreats the run over it
- [x] The Chandlery contract picks the default staircase, the other one warns before and when it is ordered, and taking it is reported as a contract that can’t be completed
- [x] Codex, tooltip, intent and log text; nothing names an unseen stratum or gives the foe’s floor

## Spec (approved by Nate, 2026-12-25)

**Outline**
- **Adds:** three contracts, each with a new named foe that exists only in runs that take it.
- **Player sees:** a contract naming the foe and its stratum, the party going after the foe, a warning at the fork, a log line and a summary entry.
- **Out of scope:** bounties (ETH-029), how strongly the party chases targets (ETH-031), payout tuning (ETH-141), route-naming contracts other than the Chandlery one.
- **Decided by Nate:** new foes, not mini-bosses; the kill is enough, no trophy to carry.

| Contract foe (working names) | Where | Fight | Guard | Pays |
|---|---|---|---|---|
| Captain Morrowless | Buried Vigil, Old Delve | HP 55, damage 6, armor 5, speed 90: faster and less armored than the Vigil-Keeper | 2 crypt sentinels | 200 Renown |
| Nan Tallowmere | Chandlery, one side of the Old Delve fork | About 80% of the Last Chandler's stats; her hits set the target burning | 2 tapers | 150 Renown |
| Brother Halite | Salt Catacombs, Underfold | HP 110, damage 15, armor 5, resists statuses | 2 cured husks | 500 Renown |

**Rules**
- **Placement:** a seeded floor of the stratum, never its last (the mini-boss is there). The contract names the stratum, not the floor, so stratum lengths stay hidden.
- **Offered** only once the Codex has seen that stratum, so Prepare never reveals one early. Needs no upgrade.
- **The foe** is a boss (Rally on bosses applies), never sleeps, stays near its post, and drops tier 2 elite loot with no dungeon exclusives.
- **Completion:** any death of the foe counts and stays counted. With every contract done, the party heads home as it does now.
- **AI:**
  - Once the foe has been seen, the party goes to its post, after survival, fighting and rest.
  - On that stratum's floors above the last, Delve explores instead of skipping ahead until the foe is seen or dead.
  - The floor-budget safety net still applies, so the party can give up and move on. Nobody turns the run back over it.
- **Fork:** the contract picks the default staircase. It outranks route preference and stance; the player's order outranks it.
- **Fork warning:** the other staircase's tooltip and route button say it would fail the contract, and so does the log when that order is given.
- **Wrong side taken:** the log and party status say the contract can't be completed this run. The run goes on, and leaving counts as a retreat.

**Worth knowing:** a slay contract taken alone is a shorter victory than the relic, and any victory opens the Underfold. The Cold Anvil (floor 3) already allows this, so I add no rule against it.

**Code**
- `src/content/contracts.ts`: optional `foe` (monster, stratum, guards) on `ContractDef`, beside the existing `count` objective on `killed`. New `src/content/contractFoes.ts` for the foes and contracts.
- `src/sim/quests/`: a floor plan hook modelled on `RELIC_PLAN_HOOK` and `RARE_UNIQUE_HOOK`, on its own RNG stream. Reuse the post and guard placement in `src/sim/combat/miniBoss.ts`.
- `src/sim/quests/rules.ts`: the hunt rule. Index it past the baseline like `SECTION_BASELINE` in `ai/engine.ts`, so other rules keep their index.
- `src/sim/ai/stanceRules.ts` (`shareMet`), `src/sim/floors/routeChoice.ts` (`wantedRoute`), `routeOrder.ts`.
- `src/meta/prepare/contracts.ts` (the offer gate), `ContractsPanel.tsx`, `RouteStrip.tsx`, the map's stair tooltip, log text, Codex.
- No state version bump expected: "can't be completed" is derived from the route taken.

**Tests:** the foe is on exactly one floor of its stratum across seeds, never the last, and absent without the contract; the kill completes it; hunting on a hand-built map; Delve doesn't skip its floors; the fork default, order and warning; the wrong side; nothing names an unseen stratum or the foe's floor.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 1, beside ETH-067 (Nate approved the wave plan).
- 2026-12-25: Nate approved contracts that name a route or a foe on one side of a fork (from the M5.7 review deck). Added below.
- 2026-12-25: Spec approved by Nate: new named foes that only the contract places, and the kill alone completes it. Started in M6 wave 1, branch `eth-026` from `m6-wave-1`. Peer review: High.
- 2026-12-25: Built on `eth-026` (06163faa to 0fdf1bf9), with ETH-067 merged in. No `STATE_VERSION` bump. Four rounds of independent review; the serious bugs they reproduced are fixed: a hurt member took the stairs alone; a hurt party walked away from a foe it had seen; a death with no killer never completed the contract; healthy members watched a hurt one fight; one member shut out by a foe it kept fleeing made the party give up falsely.
- 2026-12-25: How the hunt works now: before a fight the party rests its hurt members (below 50% HP) and goes together; once a fight starts, everyone fit joins in. If the foe is not at its post, the party explores the rest of the floor, waits 30 turns and gives up, with a log line. Seeing the foe again allows one more try in the run. Time on the floor (the turn cap, or Short Leash) always ends it.
- 2026-12-25: Beyond the spec, kept: Reckless holds on the foe's floors like Delve, because both skip exploring the same way. Not covered, as the spec asks only about the fork: leaving the stratum with the foe alive does not mark the contract as impossible.
- 2026-12-25: Checks: typecheck, lint and the full suite pass on the final code, with both items together. The builder's T0 against `m6-wave-1` (20 seeds, both dungeons) was identical. Browser check on 8bc7096b, before the last fix: Prepare, the hunt, the kill, the fork warning, the wrong side, and Short Leash's timer and hunters' log line; no console errors.
- 2026-12-25: For the balance pass: long rests before a hunt for characters with high HP; Brother Halite was fought only in a shortened Underfold (60 wins of 60 with granted levels).
- 2026-12-25: Peer review happens once, on the wave PR to `main` (Nate).
