---
id: ETH-315
title: Monsters for the deep Underfold (Danger 15 to 25)
type: content
status: idea
priority: P2
milestone: M5.5
epic: bestiary
size: M
depends_on: [ETH-230]
created: 2026-12-14
updated: 2026-12-15
---

## Summary
The bestiary thins out above Danger 16 and has only one monster (`cavern_brute`, band 7 to 99) above Danger 18, yet the Underfold reaches Danger 21 to 25. Give the deep Danger band (15 to 25) monsters of its own.

## Why
Found while specifying ETH-230: deep placeholder floors would draw from a pool of one or two monsters (corrected on 2026-12-14: the first spec note said "nothing above Danger 14"). ETH-230 caps the Danger monsters are drawn at (`StratumDef.dangerCap`) as a stopgap. Design: `docs/design/m55-deep.html`.

## Acceptance criteria
- [ ] Regular monsters cover every Danger from 15 to 25, so no floor has an empty pool.
- [ ] The `dangerCap` stopgap (strata 5 to 7) is removed by this item or by the strata items (ETH-251, ETH-252, ETH-253).
- [ ] T0: the Old Delve is unchanged.

## Notes
- The scope is open and gets decided at spec time: either pull the deep strata's regular monsters (ETH-140, ETH-251, ETH-252, ETH-253) forward so they are built early, or add shared deep "wanderer" monsters that edge-spawn across strata 5 to 7.
- ETH-230's `dangerCap` is a stopgap that this item or the strata items remove.
- Wave 4, beside ETH-251: the spec must not pull the Grove's monsters forward (shared deep wanderers, or ETH-252/253 monsters only).

## Log
- 2026-12-14: Created from Nate's answer to ETH-230 question 1.
- 2026-12-15: Replanned to M5.5 Wave 4 (waves now hold two items that build in parallel; Nate).
