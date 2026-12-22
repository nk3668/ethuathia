---
id: ETH-301
title: Open the Cartographer and sell the bonus-section access charts
type: feature
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: M
depends_on: [ETH-300, ETH-302, ETH-293, ETH-210]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Open the Cartographer and sell one access chart per bonus-section type. This item takes over the building from ETH-174 (dropped).

## Why
Give players a useful first purchase and a reason to revisit earlier floors.

## Acceptance criteria
- [x] Open the building with a quest that needs no chart: recover a surveyor's case from floor 12 of the Underfold and walk out (400 Renown). It is offered as soon as the Underfold is open. The Underfold keeps its own unlock, the first Old Delve victory.
- [x] Offer a separate chart for each section type (ETH-304 to ETH-308, ETH-311 and ETH-312). Each needs its Lost Chart plus a Chart Fragment price: Rootpaths 10, Vault Plans 15, Bellfoundry Plans 20, Survey Ledger 25, Trial Writ 30 (ETH-292). A locked chart shows which Lost Chart it needs. It names the stratum that holds it only once the party has entered that stratum. Describe each risk and reward before purchase.
- [x] Add the Cartographer and its charts to the Codex, and update the Cartographer row in `CLAUDE.md` §4 if the design changes it.
- [x] A chart is shown and sold only while its section type is in the game. The building's quest is held back until at least one type is, so nobody opens an empty Cartographer.
- [x] Fill ETH-302's `RunConfig` field from the charts owned when a run starts.
- [x] Decide with Nate whether ETH-190 (the loot-quality node) joins this first tier. **No:** it becomes its own item in Wave 13 (Nate, 2026-12-22).
- [x] Check fresh and returning profiles against ETH-292's unlock trace, plus affordability and next-run access. A respec refunds Fragments and keeps Lost Charts. ETH-174 is dropped: this item is the building.

## Spec (approved by Nate, 2026-12-22)
**Hidden until it has something to sell.** `src/content/town/cartographer.ts` holds the definitions and a repeatable `registerCartographer()`. It registers the building, the quest, the surveyor's case and the charts only if a section type is registered, and only the charts whose type is. The Town, Codex, quest list and milestones then need no filters of their own, and Wave 14 switches it on by registering a type. It runs after the section types load.

- **Access chart:** an upgrade node with the grant `{ kind: 'unlock', id: 'section.*' }`. ETH-303 finds a gate's chart by that grant.
- **Quest:** recover the surveyor's case from floor 12 of the Underfold and walk out, 400 Renown, `offerAt: 0`, tied to the Underfold.
- **Charts:** Rootpaths 10, Vault Plans 15, Bellfoundry Plans 20, Survey Ledger 25, Trial Writ 30, each with its risk and reward. No prerequisites between them. ETH-311 and ETH-312 add their own two.
- **Lost Chart requirement:** an optional `lostChart` field on `UpgradeNodeDef`. `canPurchase` returns `locked` with the reason.
- **Hint:** "carried by something deeper in the Underfold" until the Codex has seen the stratum, then its name. Spare carriers add "and sometimes by..." under the same rule.
- **Run config:** `buildRunConfig` fills `openSections` from owned `section.*` unlocks, Rematch included.
- **Quest share:** charts don't count towards the share of upgrades that offers other buildings' quests (Nate).
- **Respec:** refunds Fragments, keeps Lost Charts.
- **Saves:** no profile slice or `STATE_VERSION` change.

**Tests:** nothing appears in the shipped game; with a test type registered, the quest is offered to a fresh Underfold profile and to one that already won there; ETH-292's unlock trace; buying with and without the Lost Chart and the Fragments; no unentered stratum is named; a chart applies from the next run and on Rematch; respec; the quest share is unchanged.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; one chart per section type; takes over ETH-174.
- 2026-12-14: Charts now need a Lost Chart plus Fragments (Nate's two-reward model, ETH-292).
- 2026-12-22: Quest, prices, hint rule and respec rule taken from ETH-292. Still open for this item's spec: whether ETH-190 joins the first tier.
- 2026-12-22: M5.6 replan with Nate: added the two on-sale rules and the ETH-302 dependency (the shared `RunConfig` field). Planned for Wave 12 with ETH-303.
- 2026-12-22: Started in M5.6 Wave 12 (with ETH-303) on `eth-301-cartographer`, from `m56-wave-12`; worktree `.claude/worktrees/eth-301`. Sonnet builder, Opus review. Spec approved by Nate. Peer review: High (economy, unlocks). Nate allowed merging both item PRs into `m56-wave-12` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#351](https://github.com/nk3668/ethuathia/pull/351). T0 over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`: identical, state hashes included. A fresh-context Claude review found no blockers; its fixes are in (the harness passes on owned charts, monster counts say "at least", each chart names the Fragments its section pays).
- 2026-12-22: Found in review: nothing names the Underfold or its Lost Charts before that dungeon is open, so the Town tab and the Codex entries wait for it (`isBuildingShown`, the ETH-338 rule). The charts for ETH-311 and ETH-312 come with those items.
- 2026-12-22: For Wave 14: registering the first section type switches the Cartographer on. `test/meta/cartographerHidden.test.ts` is meant to fail then, and to be replaced.
