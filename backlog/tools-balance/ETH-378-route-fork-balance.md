---
id: ETH-378
title: M5.7 capstone - route forks and route preferences balance
type: chore
status: idea
priority: P2
milestone: later
epic: tools-balance
size: M
depends_on: [ETH-297, ETH-298, ETH-413, ETH-414, ETH-415, ETH-416, ETH-417, ETH-418, ETH-420, ETH-421]
created: 2026-12-22
updated: 2026-12-25
---

## Summary
The M5.7 balance capstone: route forks, scouting and route preferences in both dungeons.

## Why
Make sure each route has a reason to exist and that unattended parties can finish runs on any of them.

## Acceptance criteria
- [ ] Compare each route and the idle default against a baseline from before forks, measured here, with matched seeds. Report path use, objective success, detour time, survival and return-trip losses.
- [ ] Check both dungeons for forced choices, unreachable goals, stalls or routes that dominate every preference. Tune and record the results.
- [ ] Check map readability on branches, and that bonus sections still appear at their live rates with at most one of each type per dungeon.
- [ ] Tune the five route types so each is the best pick for some party or stance, and compare each alternate stratum with the one it replaces.
- [ ] Follow the seed limit in force when this starts.

## Notes
The first two criteria came from ETH-299, which was not run: M5.6 closed without it.

## Log
- 2026-12-22: Created in the M5.6 replan (Nate moved route forks to M5.7).
- 2026-12-24: No longer waits for ETH-299, which moved to `later` when M5.6 closed (Nate). It measures its own baseline.
- 2026-12-24: Dependencies and a route type check added from ETH-377. Wave 5.
- 2026-12-24: Now wave 6. It waits for ETH-420 and ETH-421, two movement loops found in wave 3, because fixing them changes the runs it measures.
- 2026-12-25: On hold and moved to `later` (Nate). M5.7 ends with the milestone review, ETH-424, and M6 follows. The numbers earlier items left for this one to tune stay as they are.
