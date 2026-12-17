---
id: ETH-210
title: Guild Hall Tier III and harder tier quests, once a deeper dungeon exists
type: feature
status: done
priority: P2
milestone: M5.5
epic: town-meta
size: M
depends_on: [ETH-170, ETH-172, ETH-230]
created: 2026-12-04
updated: 2026-12-17
---

## Summary
Tier III of the Guild Hall (and later tiers of the Smithy and Library) needs a tier quest harder than the last. That is not possible until a dungeon deeper than 6 floors can be the shallowest one on offer.

## Why
Found while specifying ETH-207. *The Long Muster* (Guild Hall Tier II) already asks to reach floor 6, and the only dungeon, The Old Delve, is 6 to 10 floors deep.
- `checkBuildingQuests` rejects any floor quest deeper than the shallowest dungeon (`depth.min`, 6).
- `checkQuestDepths` requires each tier quest of a building to ask for a strictly deeper floor than the one before.
- So no fixed-floor quest can follow *The Long Muster*. A `recover` with no `depth` (bottom floor, 6 to 10) skips both checks and would work, but the order is then unchecked.

## Acceptance criteria
- [x] Contracts get an optional `dungeon` field (the dungeon the contract is offered in, only once that dungeon is unlocked). `checkBuildingQuests` compares a floor quest against **that** dungeon's `depth.min` instead of the shallowest dungeon of all (today the Old Delve's 9); the order check (`checkQuestDepths`) and the milestone and `opens` checks are unchanged.
- [x] *The Far Muster*: the Guild Hall Tier III gate quest, reach floor 14 in the Underfold (the Catacombs' last floor, inside every roll of depth 21 to 25) and walk back out. Approved by Nate 2026-12-10; the Underfold and its unlock come from ETH-230.
- [x] Guild Hall Tier III nodes that follow `CLAUDE.md` section 4 (a numeric node sharing its tier with a capability, some pick-one rows).
- [x] Optional: `checkQuestDepths` treats a `recover` with no `depth` as the dungeon's `depth.max`, so a bottom-floor quest is still checked for order.
- [x] Pacing: `--pacing` reports the new band, and the Guild Hall tiers still finish near the targets in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.3.

## Notes
- ETH-207 first put Tier III at run 50 to 60 with *The Founding Charter*, a bottom-floor recover paying 500 Renown. Nate moved the talent trees to Tier I instead, so nothing urgent needs Tier III now.
- The Guild Hall tiers already finish around runs 73 to 81 for a fresh player (see ETH-146).

## Spec
Read from source on 2026-12-17 (`src/content/contracts.ts`, `src/content/town/guildHall.ts`, `src/meta/prepare/*`, `src/ui/prepare/components/ContractsPanel.tsx`, `tools/headless/pacing.ts`). Corrections to the item text: the shallowest dungeon is now the Old Delve at **9 to 12** floors (not 6), and tier numbers in the tree are **rows**, not bands: Tier II is rows 4 to 6 (gate `fromTier: 4`), so Tier III is **rows 7 to 9** (gate `fromTier: 7`).

### 1. The contract `dungeon` field
- **Type:** `ContractDef.dungeon?: string` (a `dungeon.*` id). Schema: `idSchema('dungeon').optional()` in `CONTRACT_KIND`; `refs` adds `{ path: 'dungeon', kind: 'dungeon', id }`, so a typo fails content validation.
- **`checkBuildingQuests`:** the floor test compares against `DUNGEONS.get(def.dungeon).depth.min` when `dungeon` is set, else against the shallowest dungeon as today (the message names the dungeon). The `opens`, milestone and `checkQuestDepths` order checks are unchanged (floor 6, then 14 passes). New check: a contract with `dungeon` whose `objective` is `reach`/`recover` with a `depth` above that dungeon's `depth.max` is already caught by the min rule; an unknown dungeon id is caught by the ref check.
- **Offering:** `availableContracts(profile, dungeonId?)` in `src/meta/prepare/contracts.ts` hides a contract with a `dungeon` unless `isAvailable(profile, def.dungeon)` (for the Underfold, its `winRuns 1` milestone) AND the run's chosen dungeon matches. `isAvailable` already knows dungeon unlocks (`available.ts`), no new gate code.
- **Prepare (`ContractsPanel.tsx`):** the row is **not shown** while the dungeon is locked (so a fresh player never sees it). Once the Underfold is unlocked and the tier quest's share is met, it shows with the note "Only offered in The Underfold" and is **greyed and unpickable while another dungeon is selected** ("pick The Underfold in the Dungeon section"). `Explain` tooltip and Codex contract page (`renderers/contract.tsx`) gain an "Offered in: The Underfold" line.
- **Picking a different dungeon afterwards:** `CONTRACTS_CHOICE.apply` runs after `DUNGEON_CHOICE` (RUN_CHOICES order) and reads `config.dungeonId`; `chosenContracts(profile, choice, dungeonId)` silently drops any chosen contract whose `dungeon` differs, then the existing fallback (first available, the relic) applies. The saved choice keeps the id, so switching back restores it, and auto-restart behaves the same way. No sim change: a `reach 14` quest in the Old Delve (max 12) would be unwinnable, which is why the drop is in meta.
- **Saves:** content-only change. Profile stores owned node ids and milestone keys, run results store `objectiveDone` by contract id; new ids need no migration. **No STATE_VERSION or profile version bump planned** (to be proven by loading a pre-change save fixture in a test; if it fails I will stop and ask).

### 2. The Far Muster (Guild Hall Tier III gate)
- `contract.far_muster`, tags `['contract', 'building']`, objective `{ kind: 'reach', depth: 14 }`, `dungeon: 'dungeon.underfold'`, `opens: { building: 'building.guild_hall', fromTier: 7 }`, reward `{ renown: 500 }` (Long Muster pays 150; the old Founding Charter plan paid 500; a floor-14 Underfold run is several times longer than a floor-6 Old Delve run), `openedText: 'you led the company into the deep fold and brought it home'`, no `offerAt` (default `TIER_QUEST_SHARE` 0.5 of Tier I and II nodes).
- Text: name "The Far Muster". Description: "The hall's last desks open only to companies that have walked the Underfold's far halls and come back. Reach the fourteenth floor of the Underfold, then walk back out of the dungeon, and the hall will open its council rooms. It does not matter what you carry." Hint: "A guild muster call: reach the fourteenth floor of the Underfold and return, to open the hall's council rooms."
- Note on the item text: floor 14 is only "the Catacombs' last floor" on the longest roll (strata 1 to 4 span floors 12 to 14); it exists in every roll (min depth 21) but may fall in the Petrified Grove. The text avoids naming a stratum.
- Tier gate on the Guild Hall: `{ fromTier: 7, name: 'Guild Hall Tier III', unlock: objectiveDone(contract.far_muster, exited: true) }`; export `GUILD_HALL_TIER_THREE_ROW = 7`.
- Log text: the existing quest text (`logText/quests.ts`) and run summary unlock line use `openedText`, so no new log code. Tooltip: the tier gate tooltip in `UpgradeTree.tsx` already reads the gate quest.

### 3. Guild Hall Tier III nodes (proposal, **needs Nate's approval, see Question 1**)
All use existing grant kinds (`capacity`, party `bundle`, `start` stock). **No node needs a new mechanic**, so the tier stays size M. Costs in Renown; ranked nodes list rank 1 price, then growth.

| Row / col | Node (id) | Kind | Effect | Cost |
|---|---|---|---|---|
| 7 / 0 | Charter Premiums (`upgrade.charter_premiums`) | numeric, 3 ranks | Contracts pay 10% more per rank (`contractRewardBonus`, stacks with Contract Bounty) | 2,400, x1.5 |
| 7 / 1 | Courier's Tonics (`upgrade.couriers_tonics`) | capability | Every adventurer starts with one quickstep tonic (`stock`, starting kit, never sold) | 4,800 |
| 8 / 0 | Company Standards (`upgrade.company_standards`) | numeric, 3 ranks | +2 evasion per rank (party bundle); value to be tuned by the T1 run | 3,000, x1.5 |
| 8 / 1 | Deep Seminars (`upgrade.deep_seminars`) | numeric, 3 ranks | Class Mastery run-end bonus +15% per rank (`masteryBonus`, stacks with Field Instructors) | 3,600, x1.5 |
| 9 / 0 | Third Contract Board (`upgrade.third_contract_board`) | capability | +1 contract slot (pick-one with the Council) | 7,500 |
| 9 / 1 | Council of Habits (`upgrade.council_of_habits`) | capability | +1 habit slot per adventurer  | 9,000 |

- Pick-one rows (as built, Nate Q2): **row 7** (Charter Premiums or Courier's Tonics) and **row 9** (Third Contract Board or Council of Habits). Row 8 buys both. Resulting maxima: see the Log (4 contract slots, 3 habit slots after the cap).
- Rule check (CLAUDE.md section 4): every row pairs a numeric node with a capability; two rows are pick-one; ranks on the numeric ones. `checkUpgradeTrees` constraints respected (no ranked unlock/start, pick-one group on one row of one building, `requires` on an earlier row).
- Cut from the approved town-trees page (Tier III there was a placeholder): Training Grounds (moved to Tier I by ETH-088), Guild Trophy Room (ETH-108 is an M7 idea needing new systems), Guild Horn (a new once-per-run rally mechanic, out of size M) and Warden (all six classes already exist). The page's Tier III is updated to the table above in the same change (`docs/design/town-trees.html` and `docs/design/README.md`).
- Habit-slot cap: CLAUDE.md says up to about 3. Nate (2026-12-17) raised `MAX_HABITS` to 4 so Council of Habits always adds a slot (base 1, Field Habits, Habit Tutor and the Council make 4). Without the Council no build passes 3. CLAUDE.md section 5.2 ("up to about 3") is left for Nate to update.

### 4. Optional order check
`checkQuestDepths` treats a `recover` with no `depth` as floor `dungeon.depth.max` (the item's wording, chosen by Nate over a `depth.min` alternative), where the dungeon is the contract's `dungeon`, else the shallowest. It is weaker than `min`: a no-floor quest passes if the deepest roll clears the earlier floor. No shipped quest lacks a depth, so nothing changes today. Test: a bottom-floor Smithy opener (deepest floor 12) before Star-Iron's floor 5 fails; after the floor 3 opener a bottom-floor tier quest passes.

### 5. Pacing
- `--pacing` already prints a band per `tierGates` entry; Tier III appears as "band 3" with no harness change. Plan: `npm run sim -- --seeds 20 --pacing` fresh solo and progressed x3 (income as in section 9.3), record band 1, 2 and 3 completion in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.3, and tune the prices so Tier I stays about run 15 to 25, Tiers I and II about run 45 to 75 (unchanged, since nothing there moves), and **Tier III done around run 110 to 140 fresh** (a new target I propose to add; Underfold income is higher per run, so a progressed player is faster). The harness counts only the cheapest member of each pick-one group, so I expect to adjust the prices after measuring.
- No new balance run: the nodes change a run only when bought (T1 direction check of 50 seeds on progressed x3 with Charter Premiums off and Company Standards III on, to confirm evasion is not a dominant node).

### 6. Files touched
`src/content/contracts.ts` (field, schema, refs, `checkBuildingQuests`, `checkQuestDepths`), `src/content/buildingQuests.ts` (Far Muster), `src/content/town/guildHall.ts` (gate, 6 nodes; if it passes ~600 lines, split Tier III into `guildHallTierThree.ts`, currently 431), `src/meta/prepare/contracts.ts`, `src/ui/prepare/components/ContractsPanel.tsx`, `src/ui/codex/renderers/contract.tsx`, `docs/design/town-trees.html`, `docs/design/README.md`, `docs/DIFFICULTY_PHILOSOPHY.md` (9.3), `backlog/INDEX.md`, this item.

### 7. Tests
- `test/meta/tierQuests.test.ts` / `buildingQuests.test.ts`: `dungeon` field floor rule (14 passes with the Underfold, fails with the Old Delve), unknown dungeon id rejected, `CONTRACTS.all()` still clean, order check (6 then 14), no-depth recover order check.
- `test/meta/guildHall.test.ts`: Tier III gate closed until the Far Muster is done, quest offered only after the Underfold unlock and 50% of Tier I and II, hidden for a fresh profile, tier gate opens via `objectiveDone`, every node's grants and pick-one groups, Council of Habits/Third Board capacities.
- `test/meta/prepare*`: dungeon mismatch drops the contract and falls back to the relic; switching back restores it.
- `test/ui/prepare.test.tsx` and `town.test.tsx`: row hidden when locked, greyed with the note on the wrong dungeon, tooltip "Offered in".
- Save fixture: an old profile loads with Tier III gate closed (no migration).
- Guards (`docs/ARCHITECTURE.md` section 11.6): extend the content guard to check a contract's `dungeon` ref and that every tier gate quest is reachable in its dungeon.

### 8. Expected T0 and size
T0 (Old Delve, 20 seeds, hash identity): **0 diffs**; a fresh profile owns nothing, the new contract is hidden and no sim code changes. Plus a short Underfold smoke run with a progressed profile owning the new nodes. Size **M** holds: one contract field, one quest, six content nodes with existing grants, one Prepare filter, tests and docs.

## Decisions (Nate, 2026-12-17)
1. **Tier III node list (content approval).** Options: (a) the table in Spec section 3 as is; (b) keep the structure but swap Company Standards for a different numeric (say +1 armor or +4 max HP per rank); (c) fewer nodes (drop row 8's pair, five nodes). **Recommend (a)**, prices to be tuned by the pacing run.
2. **Slot inflation.** Third Contract Board makes 4 contract slots and Council of Habits 4 habit slots (CLAUDE.md says habits cap about 3). Options: (a) keep both; (b) make them one pick-one row (Board or Council) and add a numeric partner in the other; (c) drop both and use more ranked numerics. **Recommend (b)**, putting Third Contract Board and Council of Habits in the row 9 pick, and Deep Seminars beside Company Standards on row 8 as the numeric pair (Courier's Tonics row 7 stays pick-one with Charter Premiums).
3. **Far Muster reward and wording.** Options: (a) 500 Renown, floor 14 as written; (b) 800 Renown (a run to floor 14 is roughly 5x a Long Muster run in time); (c) 500 Renown plus a Trophies line. **Recommend (a)**; the pacing run confirms. (Currencies stay Renown; Chart Fragments only come from deep strata and bonus sections per CLAUDE.md section 3.)
4. **Order check for a no-depth recover.** Options: (a) treat as the dungeon's `depth.min` (strict, holds in every roll); (b) `depth.max` as the item says. **Recommend (a).**

## Log
- 2026-12-04: Created from the ETH-207 spec and Nate's decision to drop Tier III for now.
- 2026-12-08: Moved to M5.5 (Nate): the second dungeon (ETH-230) is the deeper dungeon this waits for. Depends on ETH-230.
- 2026-12-10: M5.5 page approved by Nate: the `dungeon` contract field and *The Far Muster* (floor 14 in the Underfold) are the chosen route. Acceptance criteria rewritten, status ready. Depends on ETH-230 (the skeleton: dungeon and unlock); can run in any free lane after wave 1.
- 2026-12-15: Replanned to M5.5 Wave 8 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 10, was Wave 8 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 10 (branch `eth-210-guild-hall-tier-three` from `m55-wave-10`).
- 2026-12-17: Spec written (Phase 1); awaiting Nate's answers before building.
- 2026-12-17: Nate's answers: Q1 node list as proposed (prices tuned by pacing); Q2 restructure (row 7 pick-one Charter Premiums or Courier's Tonics; row 8 both Company Standards and Deep Seminars; row 9 pick-one Third Contract Board or Council of Habits); Q3 The Far Muster pays 500 Renown; Q4 the order check uses `depth.max` (not the recommendation).
- 2026-12-17: Built (Phase 2). `dungeon` field and checks, The Far Muster, Tier III gate and six nodes, Prepare filter, Codex line, tests, docs. T0 20 seeds vs `m55-wave-10`: 0 hash diffs. `--pacing`: Tier III band 3 adds 39.6 runs at 1,281 Renown a run. Underfold smoke (4 seeds, party 4, Far Muster): 3 victories ending at floor 14, 2,377 Renown a run.
- Resulting slot maxima (as built): contract slots reach at most **4** (Contract Board, Second Contract Board and Third Contract Board; habit slots are then at most 2). Habit slots reach at most **4** with Field Habits, Habit Tutor and Council of Habits (3 without the Council); then contract slots are at most 2. A test enumerates every legal build and asserts 4 contract slots and 3 or more habit slots never coexist.
- Order check with `depth.max` (Nate): no shipped quest lacks a depth, so nothing changes. It is weaker than `depth.min` (a no-floor quest after a deeper fixed floor passes if the deepest roll clears it).
- 2026-12-17: Review follow-ups and Nate's habit cap: `MAX_HABITS` 3 to 4 (tests for 4 slots and for 3 without the Council); `questOffer` is locked with "Open The Underfold first" while a dungeon contract's dungeon is shut (the gate tooltip reads it); `checkRunConfig` refuses a dungeon contract in another dungeon (headless `--contract contract.far_muster` in the Old Delve now errors); the Prepare panel uses the chosen dungeon and shows both reasons; tests for the Tier III grants and four contract slots.
- 2026-12-17: Done. Commits afa40a4 (spec), 1e614f9 (build), 4d8198f (habit cap 4 and review follow-ups). All acceptance criteria hold (the `dungeon` field, The Far Muster, Tier III nodes, the optional `depth.max` order check, pacing). Verification: `npm run check` green (the soak, headless, runSummary and workerHost files time out only under load and pass alone); T0 20 seeds vs `m55-wave-10`: all state hashes identical; pacing at 1,281 Renown a run: Guild Hall bands finish at 9.4, 24.5 and 64.1 runs (Tier III adds 39.6; about 21 runs at the Underfold's 2,377 a run). CLAUDE.md section 5.2 now says up to 4 habit slots. Size M held.
