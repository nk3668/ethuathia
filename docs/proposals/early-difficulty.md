# PROPOSED changes to early difficulty in The Old Delve

**PROPOSED changes, 2026-12-25.** This study records the settings and measurements on `main` at `e436c120`. “Current” below refers to that baseline. [ETH-427](../../backlog/tools-balance/ETH-427-early-difficulty.md) implements a separate M5.7 playtest against `6cf43e4a`. See the [combined results](../DIFFICULTY_PHILOSOPHY.md#eth-427-early-difficulty-playtest) for that branch.

**Recommendation for the next playtest.** Start with Spread out, try an Old Delve encounter budget of 2.10, and slow both depth Renown and early Mastery. At 2.10, solo wins fell from 30% to 20% and Spread out duos won 35%. At the highest density tested, buying the second berth gave no observed win-rate advantage with Spread out. Test each change separately before combining them. Reward changes below are projections, and the runs had no prior upgrades or talents.

**Patrol follow-up.** Keep ordinary patrols at 1× if testing the 2.10 room budget. Try 50% larger return waves separately at the current 1.40 budget. They brought duo return wipes into the target range in that sample, but the effect was much smaller at 2.10. [Patrol and surge results](#patrols-and-the-return-surge) include the extra XP paid on the way out.

## The jump at the Second Berth

The first adventurer won 6 of 20 runs. Adding a second Vanguard with the current default formation raised that to 16 of 20. Starting the pair on Spread out brought it down to 14. The formation change affects the first **party** the player fields. A lone adventurer has nobody to regroup with.

| Fresh party | Regroup beyond / return within, in tiles | Wins | Wipes | Retreats | Adventurer deaths | Mean turns per floor |
|---|---:|---:|---:|---:|---:|---:|
| Solo | — | 6/20 (30%) | 14 | 0 | 14 | 338 |
| Stick together | 8 / 3 | 16/20 (80%) | 4 | 0 | 11 | 312 |
| Loose | 14 / 6 | 17/20 (85%) | 2 | 1 | 12 | 309 |
| Spread out | 30 / 12 | 14/20 (70%) | 6 | 0 | 17 | 296 |

Compared with Stick together, Spread out lost four previously winning seeds and won two previously losing ones. Six more adventurers died across 40 recruits. Both formations reached the bottom 16 times. Spread out finished floors faster and banked almost the same Renown per hour at 1× (5,657 vs 5,610). It offers a real trade-off but does little to slow Town purchases per hour. Loose winning one more run than Stick together is too small a difference to rank them.

### Proposed Library progression

| Formation | Current access | Proposed access |
|---|---|---|
| Spread out | Tier II, Skirmish Treatise, 1,200 Renown | Starter default, including starter loadouts |
| Loose | Tier I, Open Ranks, 180 Renown | Unchanged |
| Stick together | Starter default | Take the formation slot in Skirmish Treatise. Keep the 1,200 price and Keep away range unlock. Rewrite the node description. |
| Rally on bosses | Tier I, Campaign Ledgers, 420 after Retreat Signals, 150 | Move only the formation to a later Tier II node requiring Stick together. Keep Delve and Plunder in Campaign Ledgers. |

Rally uses the same 8 / 3 spacing as Stick together throughout the run. A simple swap would let players buy that spacing for 570 Renown in Tier I, before completing The Sealed Index. Moving Rally closes that shortcut. The new node's price and location are open design decisions.

The [formations](../../src/content/tactics.ts), [Library grants](../../src/content/town/library.ts) and movement rules already exist. An implementation would align the default tag, fallback ID, neutral distance checks and displayed descriptions. Check regrouping, recovery and [escorting injured allies](../../src/sim/combat/escort.ts) because all use formation distances. Keep existing tactic IDs, preserve active runs and test how Prepare and saved loadouts explain a newly locked choice.

## Renown and the first Town purchases

**Depth paid 89.5% of gross solo Renown.** The mean run earned 801.5 from floors, 63.8 from time and 30 from the contract, then lost 122.7 to wipes. That leaves **772.6 banked**. The [earlier economy pass](../../backlog/tools-balance/ETH-161-meta-loop-economy-balance.md) measured 354 per run. The current sample earns 2.18 times that amount per run and 4,334 per hour at 1× versus 2,960 historically. These measurements come from different game versions.

The [depth tracker](../../src/sim/run/trackers.ts) adds `round(10 × d^1.3)` **for every floor** from 2 through the deepest reached. Floor 12 alone pays 253, on top of 1,186 already earned. Time pays 1 per 50 turns. Recover the relic pays 100. A [wipe](../../src/sim/run/wipeLoss.ts) keeps 75% rounded down. Even a floor 12 wipe keeps 1,079 from depth alone, almost enough for the 1,200-Renown Second Berth.

### Proposed test — reduce Old Delve depth rewards

Try `round(10 × d^0.8)` per new floor in The Old Delve. Keep turn income, contracts, wipe rules, prices and Underfold payouts unchanged. The tracker is shared, so scope any future adjustment to the dungeon. A global exponent edit would also reduce Underfold income.

| Deepest floor | Current cumulative depth Renown | Proposed cumulative depth Renown |
|---:|---:|---:|
| 3 | 67 | 41 |
| 6 | 312 | 149 |
| 8 | 586 | 249 |
| 10 | 960 | 370 |
| 12 | 1,439 | 511 |

Repricing the same 20 solo runs and reapplying wipe loss gives the following estimates for someone saving everything toward the Second Berth. The [pacing goal](../DIFFICULTY_PHILOSOPHY.md#9-measuring-balance) is around run four.

| Solo measure | Current | Proposed |
|---|---:|---:|
| Mean banked Renown per run | 772.6 | 351.8 |
| Lowest payout observed | 262 | 140 |
| Can afford the berth after one run | 15% | 0% |
| Can afford it by run two | 67% | 5% |
| Can afford it by run four | 99.9% | 68% |
| Mean runs until affordable | 2.25 | 4.06 |

These are projections from repeatedly drawing independent payouts with replacement from the 20 runs and summing until the balance reaches 1,200. They include overshooting the price. They exclude spending, changing builds and learning between runs. Every sampled solo reached at least floor 6 and could still buy Hardy Recruits I for 120. An earlier loss could fall short. Check short building quests and early wipes separately before lowering payouts.

## Class Mastery and talent points

**The current price per level rises linearly.** With current Mastery level `L` starting at zero, [the next level](../../src/meta/mastery.ts) costs `round(156 × (1 + 0.10 × L))`. Each step adds about 15.6 XP to the price. Cumulative requirements grow quadratically. Level 40 takes 18,408 XP in total and gives the last spendable point. Further levels give +1 max HP each.

The [original calibration](../../backlog/characters/ETH-087-class-mastery-levels.md) used 938 XP per median victory, roughly five points from zero and about 20 such victories to 40. The current six fresh solo wins had a median of **2,716 XP**, enough to reach **level 11** from zero. Even the median solo wipe earned **1,044 XP**, enough for **level 5**. These are levels at the median XP award.

### Where the XP comes from

| Current setting | Mean member XP credited | Mean depth bonus | Mean objective bonus | Mean total Mastery XP | Median XP on victory |
|---|---:|---:|---:|---:|---:|
| Solo | 1,423 | 224 | 45 | 1,691 | 2,716 |
| Duo, Stick together | 3,139 | 258 | 120 | 3,517 | 3,699 |
| Duo, Spread out | 2,857 | 254 | 105 | 3,216 | 3,546 |

Figures are rounded independently. All recruits here were Human Vanguards, so the entire award went to one guild-wide class. The top earner contributed 100% and the second 75%. A third and fourth of the same class would contribute 50% and 25%. Different classes track their own earnings and each gets a bonus.

- [Run XP](../../src/sim/stats/leveling.ts) includes kills and `14 × depth` for each new deepest floor. It feeds Mastery even when the adventurer dies. Floor progression alone contributed an average 637 of the solo member XP.
- The class also earns 25 per deepest floor reached and 150 per completed objective. Trial Hall champions can add another award. Wipes keep all Mastery XP.
- Each adventurer gets the full class point budget once talent spending is available. Two Vanguards earn toward the same pool and both can spend the full amount. Cutting the end bonus alone would leave 84% of solo Mastery income intact.

### Proposed test — exponential prices with a higher starting cost

Compare three next-level prices. Each step is rounded separately before summing. The 10% example keeps today's base and compounds it. The 5% example raises the starting price to address the first run and limits the later increase.

| Level reached | Current step | Current total | Total at `156 × 1.10^L` | Total at `400 × 1.05^L` |
|---:|---:|---:|---:|---:|
| 1 | 156 | 156 | 156 | 400 |
| 5 | 218 | 936 | 953 | 2,210 |
| 10 | 296 | 2,262 | 2,486 | 5,032 |
| 20 | 452 | 6,084 | 8,935 | 13,228 |
| 30 | 608 | 11,466 | 25,661 | 26,576 |
| 40 | 764 | 18,408 | 69,044 | 48,320 |

**Start by testing `round(400 × 1.05^L)` through level 40.** Compounding 156 at 10% still gives ten points for the median solo win and five for the median wipe. The higher base gives five and two respectively. The median same-class duo victory gives seven under either formation. This keeps in-run leveling and combat untouched.

At a constant 2,716 XP per successful solo run, level 40 takes 7 wins today, 26 with the 10% curve and 18 with the proposed 5% curve, rounding up. At the current Spread out duo mean across all results, the proposed curve takes about 15 runs. Real campaigns change as players buy upgrades, add recruits and spend talents.

**Existing saves and overflow need an explicit decision.** The [save slice](../../src/meta/slices/mastery.ts) stores XP and runs. Reinterpreting 18,408 XP under the proposed curve would drop a level 40 class to 24, potentially invalidating builds. Preserve earned levels and fractional progress when converting old saves. Test saved builds, talent-gated tactics and active runs. Price post-40 HP separately before committing to indefinite exponential growth. The current XP-to-level helper also assumes a quadratic total.

## Monster spawns and win rates

**Roughly 25% more spawns per floor reduced wins for all three parties.** Raising density toward 50% cut duo wins further. Solo stayed at four wins in each higher-budget sample, though different seeds won. Every run reached floor 3. The [fresh solo target](../DIFFICULTY_PHILOSOPHY.md) is 15–25% wins with at least 85–90% reaching floor 3.

| Old Delve budget multiplier | Budget change | Observed spawns per floor, pooled | Solo wins | Stick together duo wins | Spread out duo wins |
|---:|---:|---:|---:|---:|---:|
| 1.40 current | — | 23.18 | 6/20 (30%) | 16/20 (80%) | 14/20 (70%) |
| 1.75 | +25% | 26.01 (+12.2%) | 4/20 (20%) | 13/20 (65%) | 9/20 (45%) |
| 2.00 | +42.9% | 28.60 (+23.4%) | 4/20 (20%) | 10/20 (50%) | 12/20 (60%) |
| 2.10 | +50% | 29.44 (+27.0%) | 4/20 (20%) | 10/20 (50%) | 7/20 (35%) |
| 2.70 | +92.9% | 33.97 (+46.6%) | 4/20 (20%) | 7/20 (35%) | 4/20 (20%) |

The [encounter generator](../../src/sim/combat/encounters.ts) spends a threat budget on groups. Species cost different amounts, room capacity limits placement, and patrols have their own setting. A 50% budget increase therefore gave about 27% more monsters per floor. The 2.00 and 2.70 tests were added to get closer to the requested headcounts. The measured changes are approximate and include monsters spawned after floor generation.

| Party | Spawns per floor at 1.40 | At 2.00 | At 2.10 | At 2.70 |
|---|---:|---:|---:|---:|
| Solo | 21.09 | 26.51 (+25.7%) | 27.89 (+32.2%) | 33.39 (+58.3%) |
| Stick together duo | 24.43 | 29.61 (+21.2%) | 30.48 (+24.8%) | 35.15 (+43.9%) |
| Spread out duo | 23.76 | 29.44 (+23.9%) | 29.81 (+25.4%) | 33.20 (+39.7%) |

### What the extra fights paid

Means per run with **current** rewards. Both Vanguard recruits contribute to one class.

| Party | Budget | Deepest floor | Kills | Banked Renown | Mastery XP |
|---|---:|---:|---:|---:|---:|
| Solo | 1.40 | 8.95 | 160 | 773 | 1,691 |
| Solo | 2.10 | 8.85 | 205 | 708 | 1,807 |
| Solo | 2.70 | 8.20 | 232 | 649 | 1,837 |
| Stick together duo | 1.40 | 10.30 | 216 | 1,169 | 3,517 |
| Stick together duo | 2.10 | 9.85 | 260 | 992 | 3,410 |
| Stick together duo | 2.70 | 9.70 | 292 | 887 | 3,435 |
| Spread out duo | 1.40 | 10.15 | 209 | 1,100 | 3,216 |
| Spread out duo | 2.10 | 9.60 | 248 | 879 | 3,150 |
| Spread out duo | 2.70 | 8.65 | 246 | 666 | 2,657 |

More combat can accelerate Mastery even as wins fall. At 2.70 the solo adventurer killed 45% more foes on average and banked 9% more Mastery XP. Solo Renown still averaged 649, well above the earlier 354.

**What the three proposals would mean together.** Repricing the **2.10** solo runs gives 323 Renown per run and an estimated **4.34 runs** to afford the berth. The median victory at that density earned 2,516 Mastery XP solo and 3,856 with a Spread out duo. From zero, those awards would buy five and eight talent points on the proposed curve, down from ten and fourteen. These estimates hold the recorded fights fixed. A continuing save with slower talent growth could have different outcomes.

### How to interpret the results

- **Test 2.10 first, with 2.00 as a comparison.** At 2.10, Stick together won three more runs than Spread out. At 2.00, Spread out won two more. Those reversals make the precise value of the formation unlock uncertain. At 2.70, a Spread out duo lost 34 of 40 recruits and tied the solo win rate. That risks making the first party upgrade feel wasted.
- **Keep the first three floors accessible.** The earliest solo death was on floor 6 at the current budget and floor 4 at 2.70. Check starter quests, the first affordable purchase and the return trip as well as final victories.
- **Most losses happened before the relic.** Across the 300 runs, 127 picked up the relic and 124 of those won. Even counting all three subsequent wipes as return-trip deaths gives just 2.4%, below the 15–25% goal. Denser rooms alone did little to make the journey home dangerous.
- **Validate the actual progression path.** Follow a new company through the second berth, talent spending and first Library purchases. Check mixed classes and larger parties before making this the baseline. Higher density may also increase Trophies, equipment drops and in-run XP.

## Patrols and the return surge

The Old Delve has two separate ways to put moving enemies in the party's path.

- [Corridor patrols](../../src/sim/combat/encounterPatrols.ts) appear when a floor is built. The base roll is one group below Danger 5 and one or two groups from Danger 5 onward. Early groups have one foe, later ones two or three. The multiplier scales group count, with a roll for any fractional group. Placement needs a usable route.
- [Return waves](../../src/sim/floors/respawn.ts) appear once on eligible floors when the party comes back up after completing its contract. The [surge plan](../../src/sim/combat/surgePlan.ts) draws from near bottom-floor Danger, scales headcount with living adventurers and increases the chance of monster variants. The [placement rules](../../src/sim/combat/encounterSurge.ts) split the wave between squads and hunting patrols. Increasing corridor patrols leaves this split alone.

### More corridor patrols

At the current room budget, **50% more patrols cut both duo win rates by 15 percentage points**. Solo stayed at six wins, though two winning seeds changed. Doubling patrols made little further difference to duos as a group. At the proposed 2.10 budget, adding 50% more patrols put Spread out duos level with solo at 20%. That repeats the problem seen at the highest room density.

| Room budget | Patrol multiplier | Patrol groups per floor | Solo wins | Stick together duo wins | Spread out duo wins |
|---:|---:|---:|---:|---:|---:|
| 1.40 | 1× current | 1.36 | 6/20 (30%) | 16/20 (80%) | 14/20 (70%) |
| 1.40 | 1.5× | 2.02 | 6/20 (30%) | 13/20 (65%) | 11/20 (55%) |
| 1.40 | 2× | 2.68 | 4/20 (20%) | 12/20 (60%) | 13/20 (65%) |
| 2.10 | 1× | 1.32 | 4/20 (20%) | 10/20 (50%) | 7/20 (35%) |
| 2.10 | 1.5× | 1.97 | 4/20 (20%) | 8/20 (40%) | 4/20 (20%) |

These are whole-run wins with the current return surge. All 300 parties reached floor 3. Patrol group density covers the descent. At 1.40, the mean XP earned from patrol kills before turning back rose from **231 to 329 to 417** per party across the three patrol settings. Yet total Class Mastery per run averaged **2,808, 2,761 and 2,738** respectively. Extra patrol fights paid more XP, but fewer parties collected the relic and the return rewards. Those means weight the three party setups equally.

### How many teams wiped on the way home?

At the **current 1.40 room budget and 1× patrols**, 30 of 40 starting duos retrieved the relic. All 30 won with the current surge. Replaying those exact 30 parties with 50% larger waves caused **five wipes (16.7%) and two retreats**. Double waves caused seven wipes (23.3%) and no retreats. Both sizes produced 23 victories. The [15–25% goal](../DIFFICULTY_PHILOSOPHY.md) counts wipes among relic runs. A retreat means a survivor left without completing the contract.

| Return wave target | Wins | Wipes | Retreats | Mean wave XP per duo | Mean extra Mastery per duo vs waves off |
|---|---:|---:|---:|---:|---:|
| Off | 30 | 0 | 0 | 0 | 0 |
| Current | 30 | 0 | 0 | 372 | +333 |
| +50% | 23 | 5 | 2 | 532 | +441 |
| Double | 23 | 7 | 0 | 685 | +578 |

With current waves, Stick together duos earned **+336 Mastery** and Spread out duos **+328** on average compared with their own no-wave runs. At least one adventurer leveled up during 17 of the 30 current ascents. All six solo relic runs at these settings won under all four wave sizes. Solo averaged +178 Mastery with the current surge.

**The result depends on who reaches the relic.** At the proposed 2.10 budget and 1× patrols, 18 duos retrieved the relic. Current waves yielded one wipe, 50% larger waves two wipes, and double waves one retreat without a wipe. In the proposed Spread out setup alone, all three sizes produced seven wins from eight relic pickups. More enemies can change which fights happen, and parties arriving after a harder descent are a different sample.

### Across all five room and patrol combinations

Of 300 starts, 134 reached the turnaround with the relic, including 110 parties that started as duos. The other 166 wiped before the return. The table pools all 134 matched ascents, including solo parties. These replays share seeds and starting states, so treat them as paired observations.

| Wave target | Wins | Wipes | Retreats | Mean wave XP | Mean extra Mastery vs off | Ascents with a level-up |
|---|---:|---:|---:|---:|---:|---:|
| Off | 134 | 0 | 0 | 0 | 0 | 3 |
| Current | 132 | 1 (0.7%) | 1 | 319 | +290 | 64 |
| +50% | 119 | 12 (9.0%) | 3 | 469 | +412 | 83 |
| Double | 111 | 16 (11.9%) | 7 | 600 | +526 | 103 |

The current surge accounted for **8.4% of all adventurer XP** on these relic runs. Double waves raised that share to 14.7%. Even the doubled surge fell short of the wipe goal across the full sample. Counting seven retreats alongside the 16 wipes would overstate lethality.

**What wiped parties kept.** The single current-surge wipe was a Spread out duo at 2.10, ordinary patrols, seed 17. One member had already died before the ascent. The survivor earned 213 XP on the return, 199 from wave monsters. The class banked 4,855 Mastery for the whole run, just **49 more** than in its successful no-wave replay after losing the 150-point objective bonus. With 50% larger waves, the 12 wiped parties averaged 235 wave XP and **+68 net Mastery**. With double waves, the 16 wiped parties averaged 245 wave XP and **+80 net Mastery**. Victors in those two experiments averaged +451 and +615 respectively.

**Who bore the risk.** Of the 110 starting duos, 74 still had both members at turnaround and 36 had one survivor. At +50%, three intact duos wiped, compared with eight of the 36 lone survivors. Of the remaining 24 runs that started solo, one wiped. Check the last survivor's experience before increasing waves everywhere.

**More return hunters at the same headcount.** Requesting two extra hunter groups shifted monsters out of room squads. Mean hunter groups per ascent rose from 9.4 to 27.6 in this separate controlled comparison. Wipes stayed at **5/134 in both arms**, retreats went from three to one, and parties gained about 30 additional Mastery. This provides little evidence that rearranging a fixed wave into more patrols increases danger. The special control is explained in the measurement notes.

**Proposed next test.** Keep the standard corridor patrol count with the denser 2.10 rooms. If the goal is more danger specifically on the ascent, test +50% waves with the current rooms first. Doubling paid more Mastery for the same number of baseline duo victories. Track both wipes and individual deaths, and recheck the Mastery curve with the extra income before combining changes.

### How to read the XP comparison

There is **no special XP multiplier for a surge kill**. [Kill XP](../../src/sim/stats/leveling.ts) depends on monster threat and which adventurers share the kill. It counts toward ordinary leveling, including the HP and MP gained on a level-up. It also feeds Class Mastery at settlement.

**Wave XP** counts adventurer XP from killing monsters placed by the surge. **Extra Mastery** compares the final class award with the same party's trip home with waves disabled. These amounts overlap. Adding them together would count the same fights twice. A party may also fight enemies left from the descent. If it loses the relic, the 150 XP for completing the objective can disappear even though the adventurers keep the XP they earned fighting.

## Measurement notes

The spawn comparison covers **300 completed runs** across five budgets, three party setups and the same 20 seeds (1–20) in each cell. The opening formation table also includes a separate 20-run Loose comparison at 1.40. Each five percentage points represents one run. These small samples show direction and do not establish a reliable ranking or satisfy the larger balance gates.

1. Use [the headless runner](../../tools/headless/runner.ts) with fresh recruits, party size 1 or 2, Recover the relic, default class tactics, Steady, live bonus-section chances, no Omens, upgrades or spent talents. Override formation for duos. For example, `npm.cmd run sim -- --seeds 20 --recruits --party 2 --formation spread_out` reproduces that baseline.
2. In a separate simulator process, set only [The Old Delve's](../../src/content/dungeons.ts) `DUNGEON_OLD_DELVE.encounters.budgetMul` in memory before calling `runSeed` for each seed. Leave patrol, monster stat and reward settings alone. Teeming Dark also adds patrols and changes rewards, so it would confound this test.
3. Two runs exceeded the normal 6,000-step limit. Rerunning those seeds with an 18,000-step limit produced victories for Spread out at 1.75 on seed 10 (6,025 steps) and Stick together at 2.10 on seed 5 (6,892 steps). Each counts once. All other non-wins in the spawn comparison were wipes.
4. Sum [tracked monster spawns](../../tools/headless/spawns.ts) and divide by the sum of reached depths. Pooled density uses all 60 runs per budget. Counts include initial populations, respawns and summons. Deeper floors and longer visits can add enemies, so the floors sampled differ when a party dies early. The density figures describe what these parties encountered across their runs.

### Patrol and surge follow-up

The follow-up used 300 starts on the same seeds and recruits, 20 per cell. Of those, 120 repeated earlier setups at 1.40 and 2.10 with standard patrols. All 120 reproduced the earlier final state hashes. The other 180 tested higher patrol counts. Every run used the current XP and Renown rules. The step ceiling was 18,000. All runs finished.

Vary `patrolMul` separately from `budgetMul`. Track patrol groups by floor and group ID and track patrolling monsters by entity ID from creation. Count the party's XP across all members, including fallen adventurers. The class award uses [the normal Mastery shares](../../src/meta/mastery.ts).

For parties that turned back with the relic, copy the complete simulation state at the end of the turnaround step, before any wave. Replay each copy with the same party, wounds, inventory and dungeon. Disable respawns for the no-wave comparison. For the larger waves, keep `countMul` at 1.1 and change `extraFraction` from 0.10 to 0.65 or 1.20. This scales the expected wave target by 1.5 or 2 before placement. A wipe can end the ascent before all waves spawn. Match the monsters created on each surged floor to kill and XP events by entity ID and event order.

For a separate hunter test, isolate the [Deep Surge patrol setting](../../src/sim/stats/omenEffects.ts) in memory. Compare zero and two extra requested hunter groups with the same wave target, no extra variants, no extra loot and no reward bonus. Both cases make the same additional random draw for loot even at zero chance. Compare those two cases directly because their random sequence differs from the ordinary surge. These are experimental settings, separate from the playable Omen.
