---
id: ETH-337
title: Trace four-member pickup stalls on deep Underfold floors
type: spike
status: done
priority: P2
milestone: M5.6
epic: adventurer-ai
size: S
depends_on: [ETH-248, ETH-319, ETH-330]
created: 2026-12-17
updated: 2026-12-21
---

## Summary
Determine why pickup accounted for 56 of 117 stuck events in the ten four-member runs reported in ETH-248. Identify whether those events cost progress or reflect expected queueing.

## Why
The ETH-248 final report explicitly suggests a follow-up. ETH-319 corrected remembered item properties. ETH-327 proposes a guard for declined items, but the cause of the measured stalls has not been established.

## Acceptance criteria
- [x] Rerun the ten-seed party-of-four Underfold sample with `--stuck-by-rule`, recording the revision and comparing the counts by floor and rule.
- [x] Trace at least one recurring pickup case if present, including occupancy, pack limits, item memory and the real pickup decision. Keep unidentified properties secret.
- [x] Record a minimal reproduction and route any confirmed fix to the appropriate ticket, or document why no change is needed.

## Notes
Start at `src/sim/items/rules.ts:336–350` and `src/sim/ai/engine.ts:375–391`. The historical sample predates the final Kilns layout. Avoid treating its counts as a current baseline or changing the global timeout without evidence.

## Spec (approved by Nate, 2026-12-21)
1. **Measure** on the wave base with `--stuck-by-rule`, 10 seeds each: the ETH-248 sample (Underfold, party of 4, fresh preset) and ETH-166's `uf_ready` setup. Record the revision and the counts by rule and floor. The old figures are history, not a baseline.
2. **Trace** recurring cases: position, occupancy, pack weight and limit, item memory and the real pickup decision. Classify each as lost progress or harmless, with the turns it cost. Causes to test:
   - Working counted as stuck: `checkProgress` (`src/sim/ai/engine.ts`) sees only position and explored tiles, so sorting a loot pile for 10 decisions may report a stall while making progress.
   - Two members trading the same items: one drops what the other wants.
   - Queueing for a tile an ally stands on (`followMap`).
   - Memory and the real item still disagreeing (would go to ETH-327).
3. **Reproduce** the main cause on a small hand-built map with a fixed seed.
4. **Checkpoint with Nate.** A proven cause with a small fix gets a short fix spec for his approval and is built here, with the reproduction as its regression test. A larger fix becomes a new item. If no change is needed, record why.

**Limits:** no change to `STUCK_TURNS` or other global timeouts without evidence. Unidentified properties stay secret in traces and notes. Temporary tracing stays out of the PR.

**Peer review:** Low if it ends as findings only, High if it changes AI rules.

### Approved fix (Nate, 2026-12-21)
A bounded loot limit, built here.
- **Loot work:** picking up on the spot, dropping the least valuable, equipping from the pack, salvaging, or waiting (a queue up to 3 deep) behind a party member doing one of these. Walking to an item is not.
- **Counting:** loot work leaves the normal 10-decision count alone and has its own limit, `LOOT_STUCK_TURNS` = 50 decisions on the same spot, then the usual drop and `stuck` event.
- **Save:** one optional `AiMemory` field, absent when zero; no `STATE_VERSION` bump.
- **Not included:** the drop order ignoring weight goes to its own item.

## Findings

Measured 2026-12-21 at `6296170` (code identical to `m56-wave-2`; only backlog commits on top). Offline, 10 seeds (1-10) each. No gameplay change was made.

### Commands
- A (ETH-248 sample): `npm run -s sim -- --seeds 10 --dungeon underfold --party 4 --stuck-by-rule --jobs 5 --json A.json`
- B (ETH-166 `uf_ready`): `npm run -s sim -- --seeds 10 --dungeon underfold --preset progressed --classes vanguard,lorekeeper,reaver,outrider --talents random:25 --upgrades "upgrade.hardy_recruits*3,upgrade.field_rations*2,upgrade.artisan_implements,upgrade.fitted_straps*2,upgrade.appraisers_eye,upgrade.makers_marks*2" --stuck-by-rule --jobs 5 --json B.json`

### Counts
A: 42 stuck events in 9 runs. B: 121 in 10 runs.

| Rule and action | A | B |
|---|---|---|
| `act.pick_up` | 8 | 69 |
| `act.drop_lowest` | 4 | 16 |
| `act.explore` | 10 | 25 |
| `act.rest` | 10 | 0 |
| `act.flee` (incl. futile) | 4 | 2 |
| `act.back_off` | 2 | 3 |
| other | 4 | 6 |

By floor (all rules), `depth:events`:
- A: 6:4, 7:9, 8:2, 9:12, 10:7, 11:2, 12:2, 13:3, 14:1.
- B: 5:4, 6:2, 7:8, 8:2, 9:19, 10:7, 11:3, 12:18, 13:10, 14:13, 15:1, 16:2, 19:12, 20:8, 21:5, 22:1, 23:1, 25:5.

Pickup and drop together: A 12 of 42, B 85 of 121. The old 56 of 117 is history, not a baseline.

### Causes (all 97 pickup/drop events traced, 0 unclassified)
Each event was replayed through the harness setup, and the 10 counted decisions were classified.

| Cause | A | B | What happens |
|---|---|---|---|
| Queue behind a looting ally | 4 | 42 | 4+ waits for an ally who stands on the goal tile picking up and dropping |
| Solo sort, something dropped is picked back up | 1 | 25 | 7+ of the 10 decisions are pickup, drop or equip on one tile |
| Solo sort, nothing taken back | 4 | 8 | The same, a straight exchange |
| Part sort, part queue | 1 | 9 | A mix of the first two |
| Short sort plus walking (hazard step-out, scroll, caster) | 2 | 1 | Unrelated decisions within one tile add to the count |

- **All 97 were false alarms.** The pile or queue was advancing; no pickup/drop loop without end was seen. The same actor dropped the same item on the same tile at most 3 times in any captured window (stack units being exchanged).
- **Cost:** the first 10 turns are real work or a queue (harmless). The drop that follows is lost progress: the rule is off for 20 turns and `act.back_off` walks the member away, 1,554 member-turns across the 97 events (about 16 each) within the 59 decisions captured after each.
- **Sorts cut off:** of the 38 solo sorts, 24 still had a wanted item on the tile or an overloaded pack when dropped (A 4 of 5, B 20 of 33). The member picked something up on that tile again within the capture in only 9. With `act.drop_lowest` off, the member walks away overloaded and may drop loot elsewhere later.
- **Why queues trip:** `followMap` waits are exempt only behind a fighter (ETH-214) or a zone hold. A looter is neither, and its pickups don't move the waiter or the explored count. Several members often queue on one pile.
- **Why sorts trip:** `checkProgress` sees only position and explored tiles.
- **Drop-then-repick:** `lowestValueIndex` drops by unit value and ignores weight, so it sheds light cheap items before the heavy one that actually has to go, then picks them up again. This contradicts the `wantsItem` doc comment ("never drops something it would pick up again"). It lengthens sorts, but it terminates.

### Ruled out in these samples
- **Trading between members:** items passed on from one member to another; no item went back and forth.
- **Memory against real item:** remembered and real names and wanted flags matched in every walking decision inside every counted window. ETH-327 is not implicated.
- **`wantsItem` against drop:** no item was picked up and then dropped as the very next step.

### Reproduction
Three scenarios, all failing on the measured revision (the first two are now regressions in `test/sim/pickupStalls.test.ts`, the third goes to the drop-order item): one adventurer emptying a pile of 14 light items is reported stuck; with two in a corridor, both the sorter and the waiter are; an overloaded pack drops two light items and a jerkin, then picks both light items back up.

### Not established
- Whether items left behind were later collected by another member.
- The effect on run outcomes, depth or total turns (member-turns are not party turns).
- The causes of the `act.explore` events (10 and 25) and the other non-pickup rows. Some explore waits behind a looter were seen, so they may share the queue cause.
- The 5 `act.back_off` events (4 follow a pickup or drop give-up) were not traced as a cause of their own.

### After the fix (same commands with `--jobs 3`, 10 seeds each)

| Stuck events | A before | A after | B before | B after |
|---|---|---|---|---|
| All | 42 in 9 runs | 40 in 8 | 121 in 10 runs | 13 in 5 |
| `act.pick_up` | 8 | 1 | 69 | 0 |
| `act.drop_lowest` | 4 | 0 | 16 | 0 |
| `act.explore` | 10 | 5 | 25 | 5 |
| `act.rest` | 10 | 21 | 0 | 0 |
| `act.guard_front` | 2 | 4 | 2 | 6 |
| `act.flee` | 4 | 4 | 2 | 1 |
| `act.back_off` | 2 | 2 | 3 | 1 |
| other | 2 | 3 | 4 | 0 |

| Runs | A before | A after | B before | B after |
|---|---|---|---|---|
| Turn caps | 0 | 0 | 0 | 0 |
| Victory / retreat / wipe | 0 / 0 / 10 | 0 / 0 / 10 | 5 / 0 / 5 | 7 / 1 / 2 |
| Mean depth | 9.6 | 9.9 | 19.3 | 20.8 |
| Mean turns to run end | 5185 | 5768 | 12976 | 15160 |
| Deaths / kills | 40 / 3049 | 40 / 3201 | 28 / 9025 | 27 / 10148 |

- **Runs got longer** (A +11%, B +17%). In B most of it comes with getting further. A seed 1 is the largest: it wiped on floor 7 after 3690 turns before, and on floor 12 after 9066 turns now. A replay showed no loop.
- **`act.rest` and `act.guard_front` rose.** Traced `rest` events in A seeds 1 and 5 are the flee-cycle notices (ETH-189) on floors 10-12, not loot. `guard_front` events are Bulwark stepping up to the same foe for 10 turns. Neither was investigated further.
- The 50-turn loot limit did not fire once in the 13 runs replayed for event details (every run that still had a stuck event).
- Ten seeds do not establish a change in win rate.

Combined with ETH-361 (`6865c9aa`), 20 seeds each against the wave branch without this fix: stuck events 16 to 14 (Old Delve, solo), 22 to 1 (Old Delve, progressed party of four) and 419 to 24 (Underfold `uf_ready`). Wins 9 to 9, 20 to 20 and 10 to 12, with no turn caps. The one retreat in `uf_ready` (seed 7) is a relic carrier killed on floor 5 on the way home.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#290](https://github.com/nk3668/ethuathia/pull/290), [#279](https://github.com/nk3668/ethuathia/pull/279).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Started in M5.6 Wave 2 (with ETH-361) on `eth-337-pickup-stalls`, from `m56-wave-2`. Nate approved the spec: a small proven fix may be built here after he approves it.
- 2026-12-21: Traced: all 97 pickup and drop stalls were false alarms. Nate approved a 50-decision loot limit; built it. The drop order gets its own item.
- 2026-12-21: Verified on `6865c9aa` with ETH-361: 3,918 tests, typecheck, lint and content validation pass, plus the 10 and 20-seed runs in Findings. ETH-362 filed for the drop order.
- 2026-12-21: PR [#314](https://github.com/nk3668/ethuathia/pull/314) into `m56-wave-2`. Self-review against the approved fix found no code issues and corrected one finding. Peer review: High.
- 2026-12-21: Done. Nate authorized merging this wave's item PRs without waiting for a peer review. Merged into `m56-wave-2` in PR #314.
