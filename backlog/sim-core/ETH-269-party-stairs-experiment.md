---
id: ETH-269
title: Compare group and separate stair travel as a possible Omen
type: spike
status: idea
priority: P3
milestone: later
epic: sim-core
size: M
depends_on: [ETH-058, ETH-185]
created: 2026-12-12
updated: 2026-12-25
---

## Summary
Test requiring the living party to gather and change floors together by default. Compare it with an optional Omen that allows adventurers to cross separately. Neither rule is approved for release yet.

## Why
The AI usually regroups before descending, but each adventurer travels individually. An overdue floor can bypass regrouping. A separated party can fight on two floors and lose access to support or shared XP. Independent travel could also help a scout or a retreating adventurer, so measure whether it really adds risk.

## Acceptance criteria
- [ ] Document current behavior as a baseline. Compare both variants with identical seeds, parties, tactics and dungeon settings, initially holding rewards constant.
- [ ] In the group variant, require all living members to gather near the stairs and travel together without leaving anyone exposed between turns. In the separate variant, allow individual crossings without forcing a split.
- [ ] Exercise ascent, descent, retreat, possession, blocked stairs, immobilized allies, fallen members and the floor turn cap. Check for deadlocks and preserve the existing whole-party dungeon exit in both trials.
- [ ] Compare waiting turns, turns spent split, deaths around crossings, completion, retreat and stuck runs. Check arrival effects, XP and queued transfers happen exactly once as intended.
- [ ] Recommend a default and report whether separate travel adds enough risk to justify an Omen. Consider solo parties and parties that never split before proposing a reward.

## Notes
Start with [stairs gathering](../../src/sim/floors/rules.ts), [travel](../../src/sim/floors/index.ts) and [Omens](../risk-omens/ETH-185-minimal-omen-system.md). Record how gathering distance, action costs and blocked arrival tiles affect each trial. See [ETH-267](ETH-267-fallen-floor-scheduling.md) for activity on vacated floors.

## Log
- 2026-12-12: Nate requested this experiment during [ETH-262](../combat-items/ETH-262-status-kill-credit.md) Q3.
- 2026-12-25: Linked from [ETH-027](../quests/ETH-027-gather-delve-contracts.md). On the way home, a survivor fetches dropped Gather goods only if no living member has already left the floor. Nate chose this for now and may change it once this experiment settles how parties use stairs, so revisit that check here.
