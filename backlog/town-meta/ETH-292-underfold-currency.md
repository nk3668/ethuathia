---
id: ETH-292
title: Plan Chart Fragments, the Cartographer's currency, and its later third-dungeon unlock
type: spike
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-14
updated: 2026-12-22
---

## Summary
**Chart Fragments** are a new currency, spent at the Cartographer. They are earned in only two ways: by reaching the deep strata of the Underfold, and by claiming a bonus section (ETH-293) in either dungeon. Later, the Cartographer can use them to open a third dungeon. Settle the earning rules and the unlock path before ETH-300 and ETH-301 are specced.

## Why
The [Underfold design](../../docs/design/m55-deep.html) gives the party a much longer round trip. The Far Muster opens Guild Hall Tier III once. A repeatable reward gives players a reason to keep pushing deep, and a useful choice after a partial descent.

## Decisions (Nate, 2026-12-14)
- **Name:** Chart Fragments.
- **Sources:** only (a) going deep in the Underfold, and (b) claiming a bonus section in either dungeon. Shallow Underfold floors and ordinary Old Delve floors pay none.
- **Timing:** moved with the Cartographer and bonus sections from M5.5 to M5.6 (the M5.5 split).
- **Two kinds of reward (Nate, 2026-12-14):** Chart Fragments stay a plain currency, and alongside them there are **named pieces** (working name **Lost Charts**). Different Cartographer unlocks need one, the other, or both. Each named piece is awarded once ever, and only on a successful run.

### Proposal: Lost Charts (named pieces)
- **What:** unique, named finds such as *the Strongroom Survey* (opens Vault Plans), *the Rootwarden's Sketch* (Rootpaths), *the Founder's Bell Ledger* (Bellfoundry Plans), *the Last Page of the Survey* (Survey Ledger) and *the Champion's Writ* (Trial Writ). Each one belongs to exactly one Cartographer unlock.
- **What needs what:** each section's access chart needs its Lost Chart **plus** a Fragment price. Plain upgrades (ranked nodes, scouting in ETH-298, ETH-190's loot node, the later third-dungeon project) need only Fragments. So Fragments are the steady income, and Lost Charts decide *which* charts open, and in what order.
- **Where they come from (proposed):** each of the Underfold's seven stratum mini-bosses *can* carry one, so seven strata pair up with the seven section types, the easier sections from the shallower strata. They can't come from the sections themselves, since a section needs its chart first. Gemini's two section types take the last two strata.
- **A chance, not a guarantee (Nate, 2026-12-14):** killing the mini-boss rolls a tunable drop chance from the seeded loot stream. A failed roll pays nothing extra.
- **Never one the guild owns (Nate):** a Lost Chart already unlocked is never rolled again. That mini-boss simply has no Lost Chart to drop (a Fragment bonus in its place is optional, to decide in the spec).
- **At most 2 per run (Nate, a tunable cap, to raise as more charts arrive):** once the run has found 2, no further Lost Chart rolls happen that run.
- **Kept on a victory or a retreat (Nate):** finding one records it for this run (a run-level find, not a pack item, so it isn't lost with a fallen carrier). It's banked when the run ends in a victory or a retreat, and lost on a wipe, to be found again on a later run.
- **Readable:** the run summary lists Lost Charts found, banked or lost; the Cartographer shows locked charts with the Lost Chart they need and where it's rumored to be ("carried by a warden of the Salt Catacombs"); the Codex lists each one once found.

## Settled rules (Nate, 2026-12-22)
These are starting numbers, tuned in ETH-299. This item owns them; the [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293) quotes them.

### Earning Chart Fragments

| Source | Fragments | When |
|---|---|---|
| Salt Catacombs (stratum 4) | 4 | First arrival each run |
| Petrified Grove (stratum 5) | 6 | First arrival each run |
| Black Fathoms (stratum 6) | 8 | First arrival each run |
| Hollow Court (stratum 7) | 12 | First arrival each run |
| Underfold relic brought home | 15 | Leaving the dungeon with the relic contract complete. A wipe while a fallen party still carries the relic pays it less the 25% wipe loss, as Renown does (Nate, 2026-12-22) |
| Elder Grove | 5 | Reward claimed, either dungeon |
| Treasure Vault | 6 | Reward claimed, either dungeon |
| Silent Bellfoundry | 8 | Reward claimed, either dungeon |
| Trial Hall | 10 | Champion killed, either dungeon |
| Collapsed Survey | 12 | Reward claimed, either dungeon |
| Ember Glassworks (ETH-311) | 7 | Reward claimed, either dungeon |
| Cold Crucible (ETH-312) | 10 | Reward claimed, either dungeon |
| A mini-boss whose Lost Chart the guild already owns | 2 | Killed, once per run each |

- "Deep" starts at stratum 4. A full Underfold clear pays 45 before sections and mini-bosses; all five sections pay 41.
- Shallow arrivals, ordinary Old Delve floors and retraced stairs pay nothing. A section or stratum pays once per run, whatever is reloaded or revisited.
- The usual currency rules apply: at risk until the run ends, multiplied by Omens and rounded down per currency, 25% lost on a wipe (75% kept, rounded down: 10 becomes 7). The relic award is multiplied too.
- **Two Fragments from a mini-boss is a small third source**, shallow strata included. Nate chose it over the earlier "only two sources" rule so those fights stay worthwhile.

### Lost Charts

| Stratum | Mini-boss | Lost Chart | Opens | Price |
|---|---|---|---|---|
| 1 Mycelial Warren | The Elder Brightcap | The Rootwarden's Sketch | Rootpaths (Elder Grove) | 10 |
| 2 Drowned Cisterns | The Sump Matron | The Glassblower's Folio once ETH-311 ships; until then a spare of any chart the guild lacks | Flue Charts (Ember Glassworks) | 15 |
| 3 Ash Kilns | Kilnmaster Orsolt | The Founder's Bell Ledger | Bellfoundry Plans (Silent Bellfoundry) | 20 |
| 4 Salt Catacombs | The Reliquarian | The Strongroom Survey | Vault Plans (Treasure Vault) | 15 |
| 5 Petrified Grove | Old Ironbole | The Last Page of the Survey | Survey Ledger (Collapsed Survey) | 25 |
| 6 Black Fathoms | The Tidemarshal | The Quench-Master's Stamp once ETH-312 ships; until then a spare, as above | Crucible Seal (Cold Crucible) | 25 |
| 7 Hollow Court | The Unsworn Castellan | The Champion's Writ | Trial Writ (Trial Hall) | 30 |

- **Drop chance 50%** when the mini-boss dies. The roll comes from its own seeded stream, keyed by stratum, so owning a chart never changes any other roll.
- **What a kill pays:** chart owned when the run began, 2 Fragments; chart not owned, the 50% roll; 2 charts already found this run, nothing.
- **Spare Lost Charts** (strata 2 and 6): the same 50% roll, then one chart picked at random, with the same stream, from those the guild doesn't own and hasn't found this run. With none left to find, the boss pays 2 Fragments. Spares count towards the cap of 2.
- A mini-boss whose own chart already turned up as a spare that run pays 2 Fragments, unless the cap of 2 charts is reached (Nate, 2026-12-22).
- Omens change neither the chance nor the cap of 2. A chart found is recorded for the run, kept on a victory or retreat and lost on a wipe.
- **Hints respect discovery:** the Cartographer names the stratum ("carried by a warden of the Salt Catacombs") only once the party has entered it. Before that it says "carried by something deeper in the Underfold". For the two spare carriers it adds "and sometimes by" that stratum's warden, under the same rule. The fallen boss's log line names the chart.

### Opening the Cartographer
- **Quest:** recover a lost surveyor's case from **floor 12 of the Underfold** and walk out. Floor 12 lies in the Salt Catacombs in every roll (the stratum starts on floor 10, 11 or 12 and is three floors long).
- Offered as soon as the Underfold is open, with no share of nodes required, and pays 400 Renown (The Far Muster, floor 14, pays 500). It pays no Fragments of its own.
- Fragments and Lost Charts can be earned before the building opens. The run summary shows them and says the Cartographer will want them.

### Spending and respec
- A chart needs its Lost Chart and its price, and applies from the next descent. Plain Cartographer upgrades (ETH-298, ETH-190) need only Fragments.
- A respec refunds the Fragments spent on charts. Lost Charts stay owned for good, and so does access to any dungeon.

### The third dungeon, later
Deferred (Nate, 2026-12-22) to the milestone that builds the third dungeon. Nothing in M5.6 waits for it, and the Cartographer never shows or sells a way to a dungeon that isn't in the game.

### Unlock trace

| Step | Fresh profile | Save that already won in the Underfold |
|---|---|---|
| Underfold opens | First Old Delve victory | Already open |
| Quest offered | At once | At once, on loading the new version |
| Quest run (floor 12 and home) | 4 Fragments; kills on the way roll for the Sketch and the Bell Ledger | The same. Earlier runs pay nothing afterwards |
| A run that reaches stratum 5 | 10 more (4 and 6), so 14 banked in all | The same |
| First chart | Rootpaths, 10. The Sketch has dropped by now in at least 75% of saves (two Warren kills at 50%, plus any spare from the Cisterns) | The same |
| Respec | Fragments return; the Underfold, the Cartographer and Lost Charts stay | The same |

The first purchase never needs a chart, so the chain can't lock itself. The slow case is a guild with Fragments but no Sketch: the next Warren mini-boss is on floor 3 of any Underfold run.

## Acceptance criteria
- [x] Agree how players earn, bank and spend Chart Fragments, including retreat, wipe, Omens and repeat visits.
- [x] Set where "deep" starts in the Underfold and the payout per stratum and per section.
- [x] Trace the unlocks from a fresh profile and an existing save.
- [x] Define the later unlock condition and distinguish a full relic return from winning a shorter building contract. **Deferred by Nate** to the third dungeon's milestone.
- [x] Review ETH-300 and ETH-301 for rewards, the building quest and purchases. Check that the first purchase is reachable.
- [x] Update `docs/GAME-DESIGN.md` §3 where a rule differs from the row added on 2026-12-14.

## Notes
The 2026-12-14 proposal, kept as history. The settled rules above win where they differ.

- Keep the first Old Delve victory as the Underfold unlock. Offer a Cartographer building quest to bring back a survey from the Underfold. Bring the quest and first purchases forward from [ETH-174](ETH-174-cartographer.md). Route forks and advanced exploration follow in M5.6 (ETH-297, ETH-298). Resolve ETH-230's planned unlock handoff without gating access behind the currency earned there.
- Give the Cartographer a branch of [access charts for bonus sections](../dungeon-gen/ETH-293-cartographer-bonus-sections.md). Each chart opens one type of sealed entrance.
- **Deep source (proposed):** award Chart Fragments on first arrival in each Underfold stratum from **stratum 4** (the Salt Catacombs, Danger 10 and up, past what the Old Delve asks) onward, once per stratum per run, paying more the deeper the stratum, plus a bonus for bringing the Underfold relic home. Retracing stairs earns nothing extra. This is the only source before the first chart is bought, so the first chart's price must be reachable from one or two deep pushes.
- **Section source:** every bonus section pays a guaranteed Fragment award when its reward is claimed, in either dungeon, once per section per run.
- Let players choose between revealing a nearby supply cache or part of the route to the next stairs on future descents (an ETH-298 candidate). Show only discovered terrain types and keep the rolled depth hidden. Check overlap with the Outrider's Lay of the Land.
- Later, a completed Underfold relic run and a Cartographer chart project could permanently open dungeon three. Count earlier progress so players can buy useful maps without delaying the unlock. Avoid selling a chart until its destination exists.

## Log
- 2026-12-14: Captured Nate's currency and later dungeon idea during the M5.5 review. Building, name, payouts and timing remain open.
- 2026-12-14: Nate added Cartographer upgrades for bonus sections already generated on dungeon floors. See ETH-293.
- 2026-12-14: Nate included currency and the first Cartographer tier in M5.5. Each claimed bonus section guarantees currency in addition to its own reward, including on return visits to the Old Delve. Names, payouts and prices remain open.
- 2026-12-14: Claude review with Nate: named Chart Fragments; sources limited to the deep Underfold and bonus sections; moved to M5.6 with the rest of the Cartographer work.
- 2026-12-14: Nate: do both, a general currency and named pieces, each needed for different unlocks; named pieces awarded once, only on successful runs. Claude proposed Lost Charts carried by the Underfold's stratum mini-bosses.
- 2026-12-14: Nate: Lost Charts are a chance drop, not guaranteed; never one already unlocked; kept on a retreat as well as a victory; at most 2 per run to start.
- 2026-12-22: Started in M5.6 Wave 10 (with ETH-116 and ETH-293) on `eth-292-chart-fragments`, from `m56-wave-10`; worktree `.claude/worktrees/eth-292`. Peer review: Low (design only). ETH-292 owns the payout and price numbers, and ETH-293's page quotes them. Nate: the page leaves two open slots for Gemini's section types.
- 2026-12-22: Nate chose the standard pacing, the easy-first pairing of Lost Charts to mini-bosses, a 50% drop with 2 Fragments once the chart is owned, and a floor 12 surveyor's quest. Rules written up above, and ETH-300, ETH-301 and `docs/GAME-DESIGN.md` §3 and §4 updated to match.
- 2026-12-22: Nate approved the quest offer and its 400 Renown, and that hints respect discovery. Still open: what a mini-boss without a chart pays (needed before ETH-300 is specced), and the third-dungeon condition.
- 2026-12-22: Nate: mini-bosses without a chart of their own drop spare Lost Charts, and the third-dungeon condition waits for its own milestone. Nothing is left open here.
- 2026-12-22: Done. PR [#343](https://github.com/nk3668/ethuathia/pull/343) into `m56-wave-10`. Self-review fixed one sentence in `docs/GAME-DESIGN.md`. Merged under Nate's permission for this wave's item PRs.
- 2026-12-22: Nate approved Gemini's two section types (ETH-311, ETH-312) with their charts, prices and payouts. Added to the tables above. The spare rule for strata 2 and 6 stays until those types ship (Wave 17).
- 2026-12-22: Nate confirmed two rules from the ETH-300 build, added above: the 2 Fragments when a spare already gave the chart, and the relic’s Fragments on a wipe. Lost Charts are still lost on a wipe.
