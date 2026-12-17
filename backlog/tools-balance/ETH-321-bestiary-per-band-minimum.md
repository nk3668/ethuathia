---
id: ETH-321
title: Replace the bestiary count cap with a per-Danger-band minimum
type: chore
status: done
priority: P2
milestone: M5.5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-16
---

## Summary
`test/content/bestiary.test.ts` bounds the number of regular monsters with one hard number (50 after Wave 4). Replace it with the rule it stands for: every Danger band in each dungeon has at least N drawable monsters.

## Why
Every content item raises the cap by hand, and the two content items in a wave both edit the same line, so the second to merge always conflicts on it (ETH-252 and ETH-137 in Wave 5). The number says nothing about coverage. A per-band minimum, like the one in `test/content/deepkin.test.ts`, checks what matters and doesn't need an edit when a monster is added.

## Acceptance criteria
- [x] The hard total cap is gone. A per-band test asserts a minimum drawable count for every Danger value each dungeon's strata can reach. The Underfold Danger runs to 25.
- [x] Any upper bound that is still needed comes with a stated reason, for example to keep the pool small enough to read. It must not need editing for each new monster.
- [x] The existing coverage guards (deepkin, strata pools) still pass, or are folded into the new test.
- [x] The new minimum found a real gap (Salt Catacombs floor 10 had 2 drawable monsters), so this became a content change too (Nate, 2026-12-16): T0 identity on the Old Delve and an Underfold smoke run instead of "no sim run".


## Spec
- **N = 4** drawable monsters, the same floor the Deepkin test uses for strata 6 and 7 (`test/content/deepkin.test.ts`).
- **Drawable** = `monstersForDanger(danger, ecology).length` (`src/sim/combat/monsters.ts`, weight > 0, which already honors `handPlaced`, allow/deny tags, tag weights and `dangerCap`). No spawn logic is reimplemented.
- **Where it is checked:** for each dungeon in `DUNGEONS`, each stratum's possible floor span (`stratumPossibleSpans`, clamped to the dungeon's depth max), at that floor's Danger (`start + (depth - 1) * perFloor`), under the stratum's ecology with its `dangerCap` merged in, as `floorEcology` does. A Danger is checked once per stratum that can sit on it, because the roll decides which stratum a floor gets.
- **Upper bound:** none survives. A bigger pool is never a defect, and any count would need an edit per monster. Only the floor of 18 original monsters stays. The unscoped "Danger 1 to 11 has 5 or more" loop is replaced by the per-stratum check, which is stricter about ecology.
- **Content fix (Nate, 2026-12-16):** the Salt Catacombs ecology also allows `weeping_shade` and `grave_cantor` (restless dead, Danger 8 to 16, peak 10) at weight 0.3, so floor 10 draws 4 monsters. No new monsters; `test/content/saltCatacombs.test.ts` and `docs/design/m55-deep.html` updated. Size stays S.
- The deepkin and strata-pool tests stay as they are: they also pin which monsters are in which pools, not only counts.

## Notes
- Raised by the ETH-252 spec agent (Wave 5); Nate approved it as an item on 2026-12-16.
- Wave placement is for Nate. It is small and has no chain role, so it could replace an off-chain item (ETH-319 in Wave 9 has a free lane beside it).

## Log
- 2026-12-16: Created from a Wave 5 off-story idea (Nate approved).
- 2026-12-16: Placed in M5.5 Wave 11 (Nate: done before ETH-166); takes ETH-324 lane in Wave 8 if ETH-324 is dropped.
- 2026-12-16: Started in M5.5 Wave 8 in the lane ETH-324 freed (branch `m55-wave-8`).
- 2026-12-16: Finished. The per-stratum minimum (N=4) replaced the count cap; it found Salt Catacombs floor 10 at 2 drawable monsters, so Nate had the ecology widened with weeping_shade and grave_cantor at 0.3 (content change, size stays S). Checks: npm run check green (294 files, 3629 tests). T0 on the Old Delve, 20 seeds vs aab37e1: every metric and all 20 state hashes identical. Underfold smoke, 20 seeds vs aab37e1: wins 18 -> 15, wipes 1 -> 4 (seeds 2, 12, 14, 15, on floors 11 to 15), caps 1 -> 1, stalled 0 -> 0, stuck events 93 -> 53; grave_cantor now spawns 301 times and weeping_shade 153. Runs diverge from the first Catacombs floor, so the win and wipe change is for the ETH-166 tuning pass to read.
