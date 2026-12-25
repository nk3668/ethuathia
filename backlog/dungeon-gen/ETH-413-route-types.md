---
id: ETH-413
title: Add the five route types and the signs that name them
type: feature
status: done
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-297]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Give each branch of a fork a route type with one risk and one reward, and show it on a sign at each staircase.

## Why
Route types make the choice at a fork worth making. See `docs/design/m57-route-forks.html`, "Five route types". Their risk pays in loot on the route, not through the Omen multiplier (Nate, 2026-12-24).

## Acceptance criteria
- [x] Quiet, Laden, Blooded, Wakeful and Provisioned Way are typed content, validated at load, with the starting numbers from the page.
- [x] Each fork rolls two different types from the run seed, on a stream of its own. Rematch gives the same two.
- [x] A type applies to every floor of its branch, but not to the mini-boss itself or the return surge.
- [x] Each staircase’s sign names its stratum, route type, risk and reward, and says that going down collapses the other. It never gives a stratum’s length or the hidden depth.
- [x] Signs, tooltips, Codex entries and log messages use labels as well as color.
- [x] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### What the player sees
Nothing changes in live runs, because no dungeon forks until ETH-298. In a run with forks on:
- **Reading a sign.** When a member first sees either staircase of a fork, both signs are known, because each one names the other. Log: "Two stairs lead down. The signs read: The Lampless Galleries, by the Quiet Way, and The Chandlery, by the Laden Way."
- **The sign.** Hovering a staircase shows its full sign: "Stairs down: The Chandlery", the route type, "Risk: …", "Reward: …" and "Going down here collapses the stairs to The Lampless Galleries (Quiet Way)." A staircase known only from a map reads "Stairs down (sign not read yet)" until one of the two is seen.
- **On the branch.** The top bar's floor tooltip gives the route type with its risk and reward on each floor of the branch. Log on arrival: "The party follows the Laden Way."
- **Codex.** A new "Route types" section lists the five, each found when a sign names it. The section stays hidden until a dungeon has a fork, like Collapsed stairs. Reading a sign does not discover the stratum: that still takes going there.
- All of it is text, so nothing depends on color.

### The five types
| Type | Risk | Reward |
|---|---|---|
| Quiet Way | A quarter fewer items on the floor | A quarter fewer monsters |
| Laden Way | A quarter more monsters | Half again as many items on the floor |
| Blooded Way | Elites are 15 points more likely | Those elites carry elite loot |
| Wakeful Way | Nothing starts asleep, and half again as many patrols | Floor gear is magical more often, like two ranks of Prospector’s Eye |
| Provisioned Way | Monsters from deeper floors turn up twice as often | One extra healing potion on each floor |

- **Content:** `src/content/routeTypes.ts`, a registry of typed defs with a schema. The risk and reward text is built from the numbers, so it can't drift from them.
- **Item counts** apply to the floor's scattered items only (`gen.loot`), after Cursed Hoards' cut. A fraction is settled by one draw on a stream of its own. Caches, niches and fountains don't change.
- **The extra potion** is a Mending draught on a free room tile, never cursed, placed from its own stream.
- **Provisioned risk (Nate, 2026-12-24):** where the floor's own stratum has nothing deeper to draw (Danger 7–8 in the Galleries, 12–14 in the Kilns), the deeper monster comes from the stratum below the rejoin.
- **Blooded** uses the existing elite bonus, so it adds to an elite chance that is already above zero and never opens one.

### Where a type applies
- Every generated floor of its branch, the mini-boss floor included. The mini-boss and its guard are untouched.
- Not inside a Reach (Nate, 2026-12-24), not in the return surge or other respawns, and not on hand-built floors.
- Omens and town bonuses stack: multipliers multiply, added chances add. The Omen reward multiplier and the Prepare difficulty preview don't change.

### How it works
- The type's settings join the floor's `FloorRisk`, which only floor generation reads. The surge never reads it, so it needs no exception. New fields cover patrols, the out-of-depth chance, sleep, item counts, the extra potion and the deeper stratum's ecology.
- Two different types are rolled per fork from the run seed and the fork floor's id, on a stream of their own. They are worked out when needed and not stored, so `RunState` keeps its shape and `STATE_VERSION` stays at 63.
- The snapshot gives a staircase its sign only once it is read. It carries the two names and types and nothing about length, depth or floor ids.
- For tests and the harness only, `RunConfig.forkRouteTypes` (with a `--route-types` flag) sets the two types. It never appears in the UI.

### Out of scope
Choosing by route type (ETH-298), earlier signs and more on them (ETH-417), clicking a sign (ETH-418), and balance (ETH-378).

### Edge cases to test
- The two types always differ, and Rematch and save and load give the same two. Two forks in one run roll separately.
- Each type changes what its row says on a branch floor, and nothing above the first branch floor or from the rejoin floor down.
- Each type stacked with the Omen or town bonus that uses the same setting.
- The surge on a branch floor builds the same wave with and without a type. The mini-boss, its guard and the inside of a Reach are unchanged too.
- Provisioned finds a deeper monster on every possible fork floor of both dungeons.
- Signs before and after reading, on a mapped floor, and after the other staircase collapses. No snapshot, event or log line gives a stratum's length or the hidden depth.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons with forks off.
- A smoke run of up to 20 seeds for each type with forks on, using existing strata as stand-ins.
- Browser check of the signs, top bar and Codex.
- Peer review: **Medium**. It adds random streams, but only on forked floors. It becomes High if the diff moves an existing draw.

## Notes
Levers: `budgetMul`, `templateRamp`, `sleepChance`, `patrolMul`, `ood.chance`, `lootMagic` and the floor item counts. Omens and town bonuses stack with them.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 2.
- 2026-12-24: Leaving route types out of the return surge is built here, not in ETH-297 (already a criterion).
- 2026-12-24: Claimed by Claude for M5.7 wave 2 (with ETH-414), branch `eth-413-route-types` off `m57-wave-2`, worktree `.claude/worktrees/eth-413`. Nate decided that Provisioned draws from the stratum below when its own has nothing deeper, and that route types stop at a Reach's gate.
- 2026-12-24: Nate approved the spec.
- 2026-12-24: Built by a Claude subagent (Sonnet), checked by Claude (Opus). `npm run check` passes (422 files, 5,367 tests). T0 over 20 seeds with forks off: all the same in both dungeons. Smoke runs of 20 seeds for each type with forks on: no throws, and generated floors move the way each type says. Browser: the sign, log lines, top bar tooltip and Codex entries are right, with no console errors.
- 2026-12-24: Two lines differ from the spec's table because they were not quite true. Blooded says "Those elites often carry elite loot" (50% or 80% do, by tier). Provisioned says "at least twice as often": drawing from the stratum below adds deeper monsters to floors that had none, so the builder measured 2.8 to 3.5 times. (Reworded after review, below.)
- 2026-12-24: Filed ETH-419 for monsters named by number in status log lines, found in the browser check.
- 2026-12-24: PR #403. A fresh Claude reviewer (`eth-reviewer`) found no blockers, three minor findings and three nits, all fixed in 599736da. Provisioned now says "much more often", because Stalker's Ledger's added points are not doubled (1.65 to 2.06 times with it).
- 2026-12-24: The mini-boss and its guard keep their kinds, number and elite traits, but what the boss carries can change with the route type: an artifact has one copy, and an elite on the floor may claim it first (29 of 300 cases in the review). Kept as the existing rule.
- 2026-12-24: For ETH-298 and later: the two types are worked out from the whole list, so adding a sixth type changes the pair in runs already going. That needs the pair stored or a migration.
- 2026-12-24: Nate gave the merge go-ahead. Merged into `m57-wave-2` in #403, with the full tests run on both items together.
