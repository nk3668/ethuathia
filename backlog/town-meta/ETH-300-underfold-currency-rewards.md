---
id: ETH-300
title: Earn and bank Chart Fragments
type: feature
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: M
depends_on: [ETH-292, ETH-230, ETH-166]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Add Chart Fragments, the Cartographer's currency. They come from the deep Underfold strata, its relic, bonus sections in either dungeon and mini-bosses whose Lost Chart is owned. The amounts are in ETH-292, "Settled rules".

## Why
Let players earn their first chart on a deep Underfold expedition, before any chart is owned.

## Acceptance criteria
- [x] The deep-Underfold source pays 4, 6, 8 and 12 on the first arrival each run in strata 4 to 7, and 15 for the relic brought home, before any chart is owned. Shallow arrivals and ordinary Old Delve floors pay nothing.
- [x] Add a Chart Fragment outcome to ETH-116's encounter outcomes, for the bonus sections' guaranteed awards in either dungeon. Prevent duplicate awards on revisits or reloads.
- [x] Surface at-risk, lost, banked and spent amounts in the HUD, summary, tooltips and a Codex entry for the currency. Check victory, retreat, wipe and Omens.
- [x] Lost Charts (ETH-292): a 50% drop from the Underfold stratum mini-bosses, rolled from a stream of its own, never one the guild already owns, at most 2 per run (both tunable). A mini-boss whose chart was owned when the run began pays 2 Fragments instead. The Sump Matron and the Tidemarshal drop a spare of any chart the guild still lacks (ETH-292), or 2 Fragments when there is none. They are recorded when found, banked on a victory or a retreat and lost on a wipe. Show them in the run summary and the Codex.
- [x] Tests: a fixed seed where a mini-boss drops its Lost Chart and one where it doesn't; an owned chart never drops and pays 2 Fragments; owning a chart changes no other roll; a spare is never a chart already owned or found this run; the third find in a run is blocked by the cap; banked on retreat, lost on a wipe.
- [x] Migrate existing balances and test deterministic settlement across restarts. Keep general economy tuning outside this item.

## Spec (approved by Nate, 2026-12-22)
**Currency**
- Add `FRAGMENTS = 'fragments'` in `src/sim/run/result.ts`, and `fragments` in `src/meta/currencies.ts` (type, schema, add, subtract, `CURRENCY_INFO`).
- Extend every place that lists currencies: `runResult.ts`, `respec.ts`, `upgrades.ts`, and `CURRENCY_KEY` in `src/content/upgrades.ts`.
- Migrate the `currencies` slice (1 to 2) and `history` (8 to 9) with `fragments: 0`.

**Earning** goes through a new run tracker, `track.fragments`, so Omens, rounding and the 25% wipe loss work as they do for Trophies.

| Source | How |
|---|---|
| Strata 4 to 7: 4, 6, 8, 12 | An amount on `StratumDef`, paid on the existing `stratumEntered` event (first visit only) |
| Underfold relic: 15 | Joins the full relic contract's reward in the Underfold only. Omens multiply it, the Guild Hall contract bonus doesn't. The shorter building quests don't pay it |
| Section rewards | New `fragments` encounter outcome in `src/content/encounters.ts`, with its handler in `encounterOutcomes.ts`. The encounter's limited uses prevent a second award |
| Mini-boss whose chart is owned: 2 | See below |

**Lost Charts**
- New content kind with the five settled charts. `StratumDef` says which chart its mini-boss carries, or that it drops spares. Adding the last two in Wave 17 is then only a data change.
- Rolled at the kill, from its own stream `seedState(seed, 'lost-chart/<stratum>')`: 50%, at most 2 per run, both named constants. Order of checks: own chart already owned pays 2 Fragments; cap reached pays nothing; otherwise roll.
- Spares pick from charts neither owned nor found this run, and pay 2 Fragments if none is left.
- `RunConfig.ownedLostCharts` is filled in `src/meta/prepare/build.ts` when a run starts, and refreshed on Rematch.
- New `lostCharts` profile slice: added to on a victory or retreat, unchanged on a wipe.

**What the player sees**
- Top bar, Town panel, run summary and run history show Fragments once the player has earned any.
- The summary lists Lost Charts found, banked or lost, and says the Cartographer will want them.
- Log lines for each award, with the fallen boss's line naming the chart. Tooltips and Codex entries for the currency and for each found chart.
- Nothing names an unreached stratum or an unfound chart.

**Tests**
- The item's listed cases, plus Omens, a mid-run reload, both slice migrations and the §11.6 guards.
- Owning charts changes no other roll on the same seed.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: renamed to Chart Fragments, sources limited to the deep Underfold and bonus sections, moved to M5.6, depends on ETH-166.
- 2026-12-14: Added Lost Charts, the named one-time pieces (Nate), to this item.
- 2026-12-22: Criteria tightened to the rules Nate settled in ETH-292.
- 2026-12-22: M5.6 replan with Nate: planned for Wave 11 with ETH-302. ETH-311 and ETH-312 now propose Lost Charts for the Sump Matron and the Tidemarshal. If Nate approves them before this is built, keep the spare rule only until those types ship.
- 2026-12-22: Started in M5.6 Wave 11 (with ETH-302) on `eth-300-chart-fragments`, from `m56-wave-11`; worktree `.claude/worktrees/eth-300`. Sonnet builder, Opus review. Spec approved by Nate. Peer review: High (currency, save format). Nate allowed merging both item PRs into `m56-wave-11` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#349](https://github.com/nk3668/ethuathia/pull/349). T0 identity over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`: every gameplay field matches the base, and only the hash and the new Fragments fields differ. Of the 16 full Underfold clears, 15 earned 45 and one 47 (the spare rule below). Checked in the browser with a real Underfold run and a fresh profile. A fresh-context Claude review found no blockers; its findings are fixed.
- 2026-12-22: Decided while building: a mini-boss whose own chart already turned up as a spare that run pays 2 Fragments. A wipe while still carrying the relic pays its 15 Fragments less the wipe loss, exactly as it already pays its Renown.
- 2026-12-22: Nothing spends Fragments yet, so the "spent" part of the third criterion is only the price and refund display. ETH-301 brings the first real spending.
- 2026-12-22: Nate confirmed both rules above. Fragments can pay on a wipe; Lost Charts never do.
