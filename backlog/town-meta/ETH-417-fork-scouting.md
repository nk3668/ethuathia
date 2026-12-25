---
id: ETH-417
title: Add Cartographer scouting for route forks
type: feature
status: done
priority: P2
milestone: M5.7
epic: town-meta
size: S
depends_on: [ETH-298, ETH-301]
created: 2026-12-24
updated: 2026-12-25
---

## Summary
Two Cartographer nodes, bought with Chart Fragments, that tell the party more about a fork.

## Why
Lets players plan a route sooner. Split from ETH-298. See `docs/design/m57-route-forks.html`, "How the party chooses".

## Acceptance criteria
- [x] The first node shows a fork’s two signs as soon as the party enters the stratum above it.
- [x] The second adds each branch’s monster families and mini-boss to its sign.
- [x] Neither shows a stratum’s length, the fork’s floor number or the hidden depth.
- [x] Names and prices agreed with Nate in the spec. `docs/design/town-trees.html` is updated and its artifact republished.
- [x] Existing exploration talents and the Collapsed Survey still work as documented.

## Spec (approved by Nate, 2026-12-24)

### Outline
- **Adds:** two Cartographer nodes that tell the party about a fork before it gets there.
- **Main parts:** the nodes, reading the signs early, and more on each sign.
- **The player sees:** on entering the stratum above a fork, a log line with both signs, and the same in the top bar's tooltip. With the second node, also who lives on each branch and who guards its end.
- **Out of scope:** clicking a sign (ETH-418), more route types, and balance (ETH-378).

### The nodes
| Node | Price | Needs | Effect |
|---|---|---|---|
| Waymark Rubbings | 8 Fragments | – | Both signs of a fork are read as soon as the party enters the stratum above it |
| Field Gazetteer | 16 Fragments | Waymark Rubbings | Each sign also names the branch's monster families and its mini-boss |

- Nate chose the names and prices on 2026-12-24. Neither needs a Lost Chart. They sit in the Cartographer's tier I, and are its first two linked nodes.
- They work from the next descent, in both dungeons, and like the rest of the tree can be respecced for free between runs.

### Reading signs early
- When the first member enters the stratum above a fork, both signs count as read. For the Old Delve that is floor 1.
- The party then plans its route as if it had seen the signs. On the fork floor it goes to the staircase it wants once it knows where that is. Neither node shows where the stairs are.
- Reading a sign this way counts for the Codex's route types and for showing the route setting on Prepare, as on the fork floor.
- **Log:** "Your survey of the way ahead: below this stratum the stairs part, to the Lampless Galleries, by the Quiet Way, and the Chandlery, by the Laden Way."
- **Top bar tooltip:** a line for each branch while the party is in that stratum, and gone once the route is settled.
- Nothing is stored: it follows from the node and the floors the party has reached.

### What the second node adds
- Two lines on each sign, in the map and top bar tooltips: "Lives here: Wickfolk, Vermin, Tunnel beasts" and "Guards the end: The Last Chandler".
- It lists the families a stratum is built on. Single monsters that wander in from a neighboring stratum are left out.
- The names are shown even if the party has never met them. Their Codex entries stay undiscovered until it does.

### What it never says
No floor number, stratum length, dungeon depth or "how many floors until". Every live run has its forks, so knowing one lies below says nothing about this run.

### State and tools
- `RunConfig.forkScouting` (1 or 2) carries the nodes into the run, left out when neither is owned. The config is part of the saved state, so `STATE_VERSION` goes up by one, with a migration.
- The harness gets `--fork-scouting`.
- `docs/design/town-trees.html` gets both nodes, plus Flue Charts and Crucible Seal, which are in the game but missing from the page. Its artifact is republished.

### Edge cases to test
- With no node, one and both: what each surface says before, on and after the fork floor.
- Two forks in one run: only the one below the current stratum shows.
- A party split across the boundary between two strata, and one that has turned back for the surface.
- Lay of the Land and the Collapsed Survey's map, with and without the first node.
- A run whose set depth leaves the fork out says nothing.
- No snapshot, event, trace or log line gives a length, a floor number or the hidden depth.
- Buying, respeccing and the prerequisite. Rematch and auto-restart keep the run's scouting.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons with neither node owned, and a 20-seed smoke run with both.
- Browser check of the Cartographer tree, the log line, both tooltips and the Codex.
- Peer review: **Medium**. It rises to High if the diff changes AI rules beyond when a sign counts as read.

## Notes
A prerequisite gates a node’s first rank only. Check whether showing a fork early says too much about the length of the stratum above it.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
- 2026-12-24: Claimed by Claude for M5.7 wave 4 (with ETH-416 and ETH-418), wave branch `m57-wave-4`. Nate picked Waymark Rubbings at 8 Fragments and Field Gazetteer at 16. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec. It starts once ETH-416 or ETH-418 is finished, to stay within two items at a time.
- 2026-12-25: Building. Branch `eth-417-fork-scouting` off `m57-wave-4` with ETH-416 and ETH-418 merged, worktree `.claude/worktrees/eth-417`.
- 2026-12-25: Built in 3f1157d9, b00e1532 and b763cb76, PR #412 into `m57-wave-4`, as state version 67. Real saves from version 66 in both dungeons, each with a route order pending, load and play on as on the base.
- 2026-12-25: Browser check at b763cb76: the Cartographer tree and both purchases, the log line, both tooltips, an order at the fork, and the Codex, which gained only the two route types. No console errors.
- 2026-12-25: Fresh Claude review at b763cb76, no blockers. Nate decided two points from it. The Petrified Grove's sign lists Deepkin, which are 14 to 21% of its spawns. The route strip and orders wait until the party knows a staircase on the fork floor, because showing them on arrival gave away that the stratum ends there.
- 2026-12-25: A Rematch after a respec starts without scouting, as with other start perks. The spec's "Rematch and auto-restart keep the run's scouting" holds while the nodes are owned.
- 2026-12-25: Those two points and the review's small findings are fixed in 93f768c6. A sign no longer names the mini-boss once its route is settled. The strip was checked again in the live app: hidden on arrival, shown once the stairs were found.
- 2026-12-25: Results: typecheck and lint pass and 5,677 tests pass at 93f768c6. T0 over 20 seeds with neither node owned is the same in both dungeons at b00e1532 (later commits change only scouting, order refusals, the snapshot and text). A 20-seed smoke run with both nodes had no crashes and no turn caps.
- 2026-12-25: Nate gave the merge go-ahead without an outside review. Merged into `m57-wave-4` in #412. The town trees artifact is republished from the repo page, without its outdated "Route choice doctrine" idea.
