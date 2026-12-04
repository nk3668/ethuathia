---
id: ETH-207
title: "Guild Hall: Field Instructors, and the Training Grounds placement for ETH-088"
type: feature
status: done
priority: P2
milestone: M4
epic: town-meta
size: S
depends_on: [ETH-170, ETH-172, ETH-087]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The Guild Hall gets *Field Instructors*, a ranked Tier I node that raises the run-end Class Mastery bonus. The item also settles where *Training Grounds*, the node that opens the class talent trees, goes: ETH-088 adds it with the talent screen, from the exact definition written into that item.

## Why
Nate (2026-11-24): talent trees are opened through the town. The first plan was a Guild Hall Tier III behind a new tier quest. That plan did not survive the spec (see Spec decisions), so this item shrank to one numeric node and a handoff.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): approved with the decisions below, 2026-12-04
- [x] **Field Instructors**, `upgrade.field_instructors`, Guild Hall Tier I (row 2, column 3): 3 ranks, each adding 15% to the run-end Mastery bonus of every class in the party (`masteryBonus` capacity)
- [x] A `masteryBonus` capacity in `CAPACITY_INFO`, read by `masteryShares`; the per-member XP and the 100/75/50/25 shares are unchanged, and zero ranks changes nothing
- [x] The run summary's Mastery tooltip shows the percentage when it is above zero; Codex and tooltip text for the node
- [x] ETH-088's item holds the exact `upgrade.training_grounds` definition (below), and ETH-088 adds the node
- [x] `checkUpgradeTrees` still passes; `--pacing` shows the new Tier I numbers
- [x] T0 identity check (a fresh profile owns nothing), so 0 hash diffs

## Spec decisions (Nate, 2026-12-04)
1. **Talent trees open early.** *Training Grounds* is a **Guild Hall Tier I** node at about 1,500 Renown, typically bought around run 10 for a fresh player. A class played every run banks its full 40 points in about 20 to 25 runs, so a Tier III node at run 50 to 60 would open every played class's trees full.
2. **No Tier III and no tier quest in this item.** They wait for a dungeon deeper than depth 6 (ETH-210).
3. **Training Grounds stays hidden until ETH-088.** No hide flag. This item does not add the node. ETH-088 adds it together with the talent screen and gates on owning it.
4. **Field Instructors is in**, in Tier I, priced on the Tier I scale.

## Spec

### Field Instructors
| | |
|---|---|
| Id | `upgrade.field_instructors` |
| Place | Guild Hall Tier I, **row 2, column 3** (a new fourth column; rows 1 to 3 already use columns 0 to 2) |
| Ranks / cost | 3 ranks, 240 Renown, growth 1.5: **240 / 360 / 540** (the same prices as Contract Bounty, 1,140 in all, 3.2 fresh runs) |
| Grant | `{ kind: 'capacity', key: 'masteryBonus', amount: 15 }` per rank |
| Tags | `['party', 'numeric']` |
| Effect | the run-end Mastery bonus (25 XP per floor reached and 150 per contract or bounty completed, once per class in the party) is 15% larger per rank. It does not touch the XP members earn or the 100/75/50/25 shares. Worth about +6% of a run's Mastery per rank. |
| Description | "Veterans of the hall coach every company on what it learned below. The Class Mastery bonus you earn at the end of a run is 15% larger per rank, up to 3 ranks. It adds to the end-of-run bonus only, not to the XP each adventurer earns. Each rank costs more than the one before." |

Code: `masteryBonus` in `CAPACITY_INFO` (`src/content/upgrades.ts`); `masteryShares(result, bonusPercent)` in `src/meta/mastery.ts`, with the percent read from the owned ranks (`masteryBonusPercent`) and passed in by the mastery slice (`ProfileBefore` gains `upgrades`), `masteryGain` and the run summary. Each bonus term (depth and objectives) is rounded after the multiplier.

### Training Grounds: the definition ETH-088 adds
| | |
|---|---|
| Id | `upgrade.training_grounds` |
| Place | Guild Hall Tier I, **row 3, column 3** |
| Cost | **1,500 Renown**, one rank (4.2 fresh runs of income alone) |
| Tags | `['party', 'capability']` |
| Requires / pick-one | none; never in a pick-one group (talent trees are core) |
| Grant | `{ kind: 'capacity', key: 'talentTrees', amount: 1 }`: the schema needs a grant, and a capacity keeps the gate a plain `capacity(profile, 'talentTrees', 0) > 0`. ETH-088 adds the `talentTrees` entry to `CAPACITY_INFO` ("Talent trees": "Whether the class talent trees are open"). |
| Description | "A yard behind the hall where veterans drill the young. Opens the class talent trees: every adventurer of a class spends that class's Mastery points on their own build. Mastery XP already banks from every run, so points saved up are waiting." |

### Prices and pacing
Guild Hall Tier I today costs 9,346 Renown: 26.4 runs at fresh income (354 Renown a run), 19.5 at progressed (480). With Field Instructors (1,140) and Training Grounds (1,500) it is 11,986: **33.9 fresh runs, 25 progressed**, 7.5 and 5.5 runs later. Training Grounds is 4.2 fresh runs of income alone; bought cheapest-first it lands near run 30, and a player saving for it gets it around run 10. Tier II and the whole hall move by the same 7.5 runs (73.5 to about 81 fresh). Exact lines go in the PR from `--pacing`.

### Tests
- Field Instructors: the bonus grows 15% a rank on the depth and objective terms; per-member XP and shares are unchanged; zero ranks changes nothing.
- `checkUpgradeTrees` passes; the Guild Hall tree tests count the new node.
- T0: `npm run sim -- --seeds 20 --compare origin/main --jobs 3`, 0 hash diffs (a fresh profile owns nothing).

### Deferred
No Tier III and no new tier quest here. A fixed floor can't pass both content checks while the only dungeon is 6 to 10 floors deep: see ETH-210.

## Notes
- ETH-088 reads `upgrade.training_grounds` (or the `talentTrees` capacity). Keep the id stable.

## Log
- 2026-12-04: Created from the M4 plan with Nate, so ETH-088 has its gate.
- 2026-12-04: Started (wave 2 of M4), branch `eth-207-guild-hall-tier-three`. A Sonnet agent wrote a Tier III spec for Nate's spec gate.
- 2026-12-04: The spec found that no fixed floor can pass `checkBuildingQuests` and `checkQuestDepths` together (every dungeon is 6 to 10 floors, and The Long Muster already asks for 6), and that Tier III would open talent trees at run 50 to 60. Nate decided: no Tier III, Training Grounds is a Tier I node that ETH-088 adds, and Field Instructors joins Tier I. Renamed, size S. Tier III moved to the new idea ETH-210.
- 2026-12-04: Built. `masteryBonus` capacity, `masteryBonusPercent` (`src/meta/mastery.ts`), `ProfileBefore` gains `upgrades`, Field Instructors at row 2, column 3 (240 / 360 / 540 Renown). Measured `--pacing` for Guild Hall Tier I: 26.4 to 29.7 fresh runs (19.5 to 21.9 progressed); both tiers 73.5 to 76.7 (56.6 progressed). With Training Grounds at 1,500 added by ETH-088: Tier I about 33.9 fresh and 25 progressed, both tiers about 81. The Long Muster is now offered at 5 of 9 Tier I slots (was 4 of 8). T0: 20 seeds against origin/main, all hashes equal. `npm run check` passes (1980 tests). PR opened; status pending-review.
- 2026-12-04: Reviewed by the orchestrator: `masteryBonusPercent` now reuses `capacity()`. Verified `npm run check` and T0 (20 seeds, all hashes equal). Merged with ETH-199 (#157). Status done.
