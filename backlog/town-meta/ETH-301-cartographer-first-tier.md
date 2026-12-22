---
id: ETH-301
title: Open the Cartographer and sell the bonus-section access charts
type: feature
status: idea
priority: P2
milestone: M5.6
epic: town-meta
size: M
depends_on: [ETH-300, ETH-293, ETH-210]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Open the Cartographer and sell one access chart per bonus-section type. This item takes over the building from ETH-174 (dropped).

## Why
Give players a useful first purchase and a reason to revisit earlier floors.

## Acceptance criteria
- [ ] Open the building with a quest that needs no chart: recover a surveyor's case from floor 12 of the Underfold and walk out (400 Renown). It is offered as soon as the Underfold is open. The Underfold keeps its own unlock, the first Old Delve victory.
- [ ] Offer a separate chart for each section type (ETH-304 to ETH-308 and Gemini's two). Each needs its Lost Chart plus a Chart Fragment price: Rootpaths 10, Vault Plans 15, Bellfoundry Plans 20, Survey Ledger 25, Trial Writ 30 (ETH-292). A locked chart shows which Lost Chart it needs. It names the stratum that holds it only once the party has entered that stratum. Describe each risk and reward before purchase.
- [ ] Add the Cartographer and its charts to the Codex, and update the Cartographer row in `CLAUDE.md` §4 if the design changes it.
- [ ] Decide with Nate whether ETH-190 (the loot-quality node, M8) joins this first tier.
- [ ] Check fresh and returning profiles against ETH-292's unlock trace, plus affordability and next-run access. A respec refunds Fragments and keeps Lost Charts. ETH-174 is dropped: this item is the building.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; one chart per section type; takes over ETH-174.
- 2026-12-14: Charts now need a Lost Chart plus Fragments (Nate's two-reward model, ETH-292).
- 2026-12-22: Quest, prices, hint rule and respec rule taken from ETH-292. Still open for this item's spec: whether ETH-190 joins the first tier.
