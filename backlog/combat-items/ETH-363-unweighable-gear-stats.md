---
id: ETH-363
title: Let auto-equip compare gear when a stat has no weight
type: bug
status: done
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-361]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
Clearly better gear stays in the pack when the worn piece has a stat the AI cannot weigh, such as Carry or Speed.

## Why
`weighTotals` (`src/sim/items/gearValue.ts`) returns null when a differing stat has no weight or a multiplier differs. A comparison that is also a tradeoff is then never an upgrade. Confirmed at floor 19: identified Dusk treads, plain or affixed, are not put on over identified Soft boots with Bearing (Carry) or Windstride (Speed). ETH-353 saw identified treads left in packs; those items were not recorded, so this may not be the cause there.

## Acceptance criteria
- [x] A stated rule covers every stat gear can roll: weighed, or deliberately left to the player with the reason shown.
- [x] Identified Dusk treads replace Soft boots with Bearing, or the log explains why they were held.
- [x] Two items never swap back and forth.
- [x] Hidden properties of unidentified gear are never read.

## Notes
Options for the spec: give the remaining stats weights, or ignore a small unweighed loss when the weighed gain is large. Today the piece is held without a log line. Peer review: High (AI decisions).

## Spec (Nate, 2026-12-22: "Give each a weight")
**Rule.** Every stat that gear can roll has a weight, so any two pieces without triggers can be compared. First drafts, in the same "evasion points" as the rest, for the balance item to tune:

| Stat | Weight | Example |
|---|---|---|
| Carry | 0.15 per point | Bearing, +4: 0.6 |
| Speed | 0.3 per 1% | Windstride, +4%: 1.2 |
| Sight | 0.5 per point | Farsight, +1: 0.5 |
| Status resistance | 0.05 per 1% | Warding, +10%: 0.5 |
| Healing received | 0.6 per point | Mending Hands, +1: 0.6 |

- Speed is a multiplier. Weigh it by the difference between the two totals, so the comparison stays a difference of sums: if A beats B, B never beats A, and there are no longer cycles.
- Any other multiplier, and gear with triggers, stays held for the player.
- No role overrides for the new stats yet.
- A content check fails if a gear property (def, enchantment, affix or artifact) changes a stat, by an operation, that has no weight. The builder first lists every such pair from the content; if one is missing from this table, stop and report it.
- The trace line names the new stats. Unidentified gear is still judged only by what is known.
- Update the "no weight" passages in `gearWeights.ts`, `gearValue.ts`, `equipment.ts` and `docs/ARCHITECTURE.md` §items, and any tooltip or Codex text that says such gear is left to the player.

**Alternatives Nate turned down:** ignore small unweighed losses; keep holding the item and only explain why.

**Checks:** identified Dusk treads against Soft boots with Bearing and with Windstride; a seeded property test that no set of items cycles; the 20-seed runs before and after on the Old Delve (solo and a progressed party of four) and the Underfold (`uf_ready`). No tuning.

## Log
- 2026-12-21: Filed at Nate's request from the ETH-361 build (M5.6 Wave 2). Not placed in a wave.
- 2026-12-22: Started in M5.6 Wave 8 (with ETH-370 and ETH-371) on `eth-363-unweighable-gear-stats`, from `m56-wave-8`. Claude (Sonnet builder, Opus orchestrator). Nate authorized merging this wave's item PRs into the wave branch; the PR to `main` waits for Nate.
- 2026-12-22: Done in PR [#334](https://github.com/nk3668/ethuathia/pull/334) into `m56-wave-8`. Self-review asked for three test fixes, all made; no open findings. 4,044 tests, typecheck, lint and content validation pass after merging the wave branch. 20 seeds each, before and after, no turn caps. Old Delve solo: wins 10 to 9 (seed 15, not traced), stuck 10 to 11, Trophies 945.5 to 910.8. Old Delve party of four: wins 20 to 20, stuck 14 to 14, Trophies 1,711.6 to 1,720.3. Underfold `uf_ready`: wins 16 to 18, stuck 52 to 19, Trophies 16,209.0 to 16,884.4. The weights are first drafts for the balance items (ETH-360, ETH-299); nothing was tuned. The unidentified-gear gate now counts these stats by weight, so an unidentified Owl-eye ring can go into an empty slot. Noticed, not changed: a wearer untrained with an item keeps its full Speed bonus, since training halves flat bonuses only. Peer review: High, recommended on the wave PR; Nate authorized merging this wave's item PRs into the wave branch.
