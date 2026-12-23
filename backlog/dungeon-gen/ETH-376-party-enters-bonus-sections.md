---
id: ETH-376
title: Let the party decide when to enter, explore and leave a bonus section
type: feature
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303]
created: 2026-12-22
updated: 2026-12-23
---

## Summary
Teach the party what to do at an open gate: when to go in, how to gather, and when to leave. Split from ETH-303, which builds the gate.

## Why
Give players control over optional detours without making idle parties wait. See the [bonus sections page](../../docs/design/m56-bonus-sections.html), "When the party goes in".

## Acceptance criteria
- [x] The party considers an open section once the stairs down are known and no enemy is in sight, gathers at the gate and goes in together.
- [x] The stance decides: *Steady*, *Plunder* and *Reckless* enter all; *Cautious* enters at 70% combined HP or more, and the Elder Grove when anyone is below 70%; *Delve* and *Fall back* enter none. The trace gives the reason for entering and for passing.
- [x] A retreat order always wins. No new detours on the way home, and no going back in after fleeing.
- [x] When the floor's time limit runs out, the party leaves. An opened section raises that limit by its share of the floor area.
- [x] A possessed adventurer can enter any open section whatever the stance, and the others follow the formation as usual.
- [x] Test entered and skipped routes on the same seed for every stance, including return visits, a mid-run reload and the trip home. No new stuck cases at the gate.
- [x] Runs without an open section replay exactly as before (T0).

## Spec (approved by Nate, 2026-12-22)
**When it goes in**
- The party remembers a gate, holds its chart, sees no enemy and knows the stairs down. On the bottom floor, "nothing left to explore" replaces the stairs.
- It never sets off while heading out, past the floor's turn limit, or after fleeing that section.
- On the explored bottom floor, with an enemy in sight, the party goes after it together, then visits once nothing is in sight (Nate, 2026-12-22). Fleeing, healing, zones, every way home and Cautious's 70% line still win. Possessed members aren't directed. With no way to the enemy it waits. The floor's turn limit or stuck detection ends it, and the party then goes home without the section.
- Finished contracts still send the party home first. So picking up the relic can mean a bottom-floor section is skipped.

**The stance decides** (the lead's pick)

| Stance | Enters |
|---|---|
| Steady, Plunder, Reckless | Always |
| Cautious | At 70% combined HP or more. A section marked as healing (the Elder Grove) is the reverse: below 70% for any member |
| Delve, Fall back | Never |

- HP is checked when the party sets off, not again inside. Cautious still turns for home at 40%, as now.
- The trace gives the reason for entering and for passing.

**Gathering, exploring, leaving**
- Members gather at the gate, then one opens it and they go in together. Possessed members aren't waited for, and members already inside count as gathered.
- Inside, exploring, pickups, encounters and corpses work as on any floor. Using a section's reward stays with each section item.
- The party leaves when the section is explored, the turn limit runs out, a retreat starts, the stance changes to one that never enters, or a fleeing member gets out.
- With a possessed lead, the others follow as they do today.

**Build**
- New `src/sim/floors/sectionVisit.ts`: the decision, `checkSectionVisit` (called from `ruleDecide` beside `checkFloorNet`), one condition and one rule action. `floors/rules.ts` is already 547 lines.
- State: an optional per-floor visit stage (gathering, inside, done, fled) in the floors domain, absent until a visit starts, with an invariant. No `STATE_VERSION` bump expected.
- Baseline rule: evaluated after the loot rules and before regroup, but **indexed past the end of the baseline**, as `RALLY_BASELINE` is in `src/sim/ai/engine.ts`. Existing rule indexes and hashes then don't move. Add it to `currentBaseline` for save repair.
- `openedSectionTest` callers (`navigate.ts`, `items/rules.ts`, `encounterRules.ts`, `corpses.ts`): switch to one actor-aware helper that lifts the bar during a visit. `cond.delve_ready` keeps counting only the main floor, and stands down while a section is wanted or being visited, so Reckless doesn't descend first.
- `openGate` (`gates.ts`): also allowed for a party member whose party is gathered for a visit. Never for monsters.
- `BonusSectionDef`: an optional "heals" marker for the Cautious exception.
- Reuse `gatheringAt`, `partyLead`, `followsIntoSection`, `followMap`, `stanceBlock` and `floorTurnCap`, which already counts a joined section.
- Text: log lines for entering and for giving a section up. The Codex shows each stance's section rule only once a section type exists, so nothing leaks early.
- Gate text (`chartNeeded` in `sectionCharts.ts`): add that a chart bought now works from the next descent. This fixes the Wave 12 finding.

**Tests:** every stance entering or passing on the same seed; the bottom floor; Cautious on both sides of 70%, healing marker included; gathering with a possessed or stuck member; fleeing out against recovering inside; turn limit; retreat order; stance change inside; return visit; reload at each stage; the trip home; no new stuck cases; an unseen gate changes nothing.

## Notes
- Built and tested on ETH-302's test section: no real type exists until Wave 14.
- Using what a section holds is a rule of its own, supplied by each section item. The baseline only seeks out fountains (ETH-116).
- Update the "Order of work" and "Who builds what" lines on the bonus sections page, and republish it in the same change.
- Peer review: High (AI rules).
- From ETH-303: `followsIntoSection` (`src/sim/floors/rules.ts`) already brings the party in behind a possessed lead. The filters to lift are the `openedSectionTest` calls. See "Bonus sections" in `docs/ARCHITECTURE.md`.
- From the Wave 12 browser check: a chart bought during a run doesn't count until the next one, but the locked gate still says "It needs Vault Plans, sold by the Cartographer" to a guild that now owns it. Say that it applies from the next run.

## Log
- 2026-12-22: Split from ETH-303 in the M5.6 replan (Nate). Planned for Wave 13.
- 2026-12-22: Started in M5.6 Wave 13 (with ETH-190) on `eth-376-party-enters`, from `m56-wave-13`; worktree `.claude/worktrees/eth-376`. Sonnet builder, Opus review. Spec approved by Nate. Peer review: High (AI rules). Nate decided: on the bottom floor the party enters only after exploring it, and a section is fled once a fleeing member gets out through the gate. Nate allowed merging both item PRs into `m56-wave-13` after Claude’s checks and a fresh-context Claude review, as this wave’s waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Review found that waiting on the bottom floor failed against enemies that hang back (4 of 12 runs stood watching, then went home). Nate decided the party goes after the enemy in sight, then visits once nothing is in sight. Built as `floors/sectionHunt.ts`.
- 2026-12-22: Done in [#355](https://github.com/nk3668/ethuathia/pull/355). Without an open section, T0 over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready` matches the base in every state hash. 4,309 tests pass.
- 2026-12-22: A fresh-context Claude review, in two rounds, reproduced three defects, all fixed: an enemy in sight on the explored bottom floor made the party skip the section for good; waiting out a damaging zone could end the visit; and in the chase the lead stood waiting for a member who was fighting alone. The last fixes were checked by the orchestrating session, not by a third review round.
- 2026-12-22: Smoke runs with the test section open (10 seeds, progressed party of three, each stance) named no section rule in any stuck event. Delve and Cautious get stuck often with or without a section: filed as ETH-382.
- 2026-12-22: For later items: a wounded Steady party also goes after strong foes on the bottom floor, which follows from Nate’s decision. Once a visit is over, the party may still fetch items it saw inside, but never explores there again. A section on the bottom floor is often skipped once the relic completes the contracts.
- 2026-12-23: Nate confirmed that a wounded Steady party also goes after strong foes on the explored bottom floor.
