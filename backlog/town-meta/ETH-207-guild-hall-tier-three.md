---
id: ETH-207
title: Guild Hall Tier III - its tier quest and the Training Grounds node that opens talent trees
type: feature
status: in-progress
priority: P2
milestone: M4
epic: town-meta
size: M
depends_on: [ETH-170, ETH-172, ETH-087]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The Guild Hall gets a Tier III: a tier gate opened by a harder Guild Hall quest, and the *Training Grounds* node, which opens the class talent trees (ETH-088). Mastery XP banks before then, and the points wait.

## Why
Nate (2026-11-24): talent trees are opened through the town; they belong in the building trees too. ETH-088 puts *Training Grounds* in a Guild Hall Tier III, which doesn't exist yet. Building tiers open through a harder quest in the building's theme once 50% of its available nodes are bought (`CLAUDE.md` §4, ETH-170).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the tier quest, the node's row, column and cost, and any other Tier III nodes
- [ ] A third `tierGates` entry on the Guild Hall (`src/content/town/guildHall.ts`), opened by a new tier quest in `src/content/buildingQuests.ts` themed on the guild (as *The Long Muster* opens Tier II). The quest is offered at the usual `TIER_QUEST_SHARE`.
- [ ] **Training Grounds**, id `upgrade.training_grounds` (pinned now: ETH-088 gates the talent screen on owning it). A one-rank capability node. Until ETH-088 merges, its tooltip says it opens the class talent trees, and owning it has no other effect.
- [ ] Tier III leaves room for later nodes (e.g. a numeric node sharing the tier with the capability, per `CLAUDE.md` §4); fill them only if the spec agrees.
- [ ] `checkUpgradeTrees` and `checkQuestDepths` still pass; the pacing harness (`--pacing`) reports Tier III. Codex, tooltip and log text for the quest and the node.
- [ ] Tests for the gate and the quest. T0 identity check (a fresh profile can't reach Tier III), so 0 hash diffs.

## Spec (draft for Nate)

Written 2026-12-04 against `main` (`7ae1f04`). Numbers come from `tools/headless/pacing.ts` at the ETH-161 incomes (fresh solo 354 Renown a run, progressed x3 480). No game code is changed yet.

### 1. The tier quest: *The Founding Charter*

| | |
|---|---|
| Id / file | `contract.founding_charter`, `src/content/buildingQuests.ts` (plus `item.founding_charter`, a `relic`, never dropped) |
| Objective | `{ kind: 'recover', item: 'item.founding_charter' }` with **no `depth`**: the charter lies on the **bottom floor**, then the party walks out (`opens: { building: 'building.guild_hall', fromTier: 7 }`, gate unlock `objectiveDone` + `exited: true`, as *The Long Muster*) |
| Reward | `{ renown: 500 }` (Long Muster 150, Library Tier II 300, Smithy Tier II 250 Trophies: the hardest guild ask pays the most) |
| Offered | at `TIER_QUEST_SHARE` (50%) of the Guild Hall's nodes in open tiers, as always, and only after the Tier II gate is open (the gate must be the next closed one) |
| Flavour | The guild's founding company went to the bottom of the dungeon and never came back; their charter is the licence to run a training yard. Fits the hall's own theme: *Long Muster* proved the company can go deep, this one fetches the guild's origin from the deepest point. |

**Why no floor number.** `checkBuildingQuests` fails any floor quest deeper than the shallowest dungeon (`depth.min`, today 6, the only dungeon is The Old Delve at 6 to 10), and `checkQuestDepths` needs each tier quest strictly deeper than the one before. *The Long Muster* already asks for floor 6, so **any fixed floor for Tier III breaks one check or the other**. A `recover` with no `depth` sits on the bottom floor (6 to 10, hidden), is skipped by both checks (`contractFloor` is `undefined`), and is deeper than floor 6 on average. It needs no new sim code: `quests.relic` already places bottom-floor relics for the first contract. Existing quests never needed this; it is the one real finding of this spec (see questions).

### 2. Training Grounds

| | |
|---|---|
| Id | `upgrade.training_grounds` (pinned) |
| Row / column | Tier III, row **7** (`GUILD_HALL_TIER_THREE_ROW = 7`, next to `GUILD_HALL_TIER_TWO_ROW`), column **0** |
| Cost / ranks | **4,500 Renown**, one rank (12.7 fresh runs, 9.4 progressed; above the 3,600 top of Tier II, as costs grow by tier) |
| Grants | none today. It is a capability whose only effect is that ETH-088 reads ownership. It needs a grant to pass the schema: `{ kind: 'unlock', id: 'feature.talent_trees' }` is **new content/registry surface and not wanted**; instead allow an empty `grants` for it, or (recommended) grant nothing and add the id to a tiny allow-list in `checkUpgradeTrees`. Builder decides which is smaller; ETH-088 reads `rankOf(profile, 'upgrade.training_grounds') > 0` either way. |
| Tags | `['party', 'capability']` |
| Not exclusive | it shares no pick-one group: talent trees are core, so it must never be traded away |
| Description | "A yard behind the hall where veterans drill the young. Opens the class talent trees: every adventurer of a class spends that class's Mastery points on their own build. Mastery XP already banks from every run, so points saved up are waiting." |
| **Before ETH-088 lands** | Recommended: **visible and buyable, with an honest note**. Description gets a second sentence "The talent screen arrives in a later update; until then owning this changes nothing." Reasons: a fresh profile cannot reach Tier III, ETH-088 is the very next item, a hidden tier makes the town's tier divider and `--pacing` lie, and respec is free so buying early costs nothing permanent. ETH-088 deletes the sentence. Alternative (hide Tier III until ETH-088): needs a feature flag and a second pacing path; not recommended. |

### 3. Other Tier III nodes (minimum: one)

Already in the hall: party size (Second Berth), contract slots (two pick-one choices), contract pay, habit slots (Habit Tutor), recruit unlocks (Outrider, Fenling, Lorekeeper), HP, status resistance, in-run XP (Guild Chronicles), rations, mending draught, flee speed, two Omen unlocks. Nothing yet speaks to Mastery, which is exactly what the tier is about.

| Id | Row / col | Name | Cost | Ranks | Effect |
|---|---|---|---|---|---|
| `upgrade.training_grounds` | 7 / 0 | Training Grounds | 4,500 Renown | 1 | opens talent trees (above) |
| `upgrade.field_instructors` | 7 / 1 | Field Instructors | 1,800 Renown, growth 1.5 (1,800 / 2,700 / 4,050) | 3 | the run-end **Mastery bonus** (`MASTERY_BONUS_PER_DEPTH` and `PER_OBJECTIVE` terms) is 15% larger per rank, so seasoned classes earn talent points faster |

This follows the §4 rule that a capability shares its tier with a numeric node. It is **not** pick-one (rows 3, 5 and 6 already are, so "some tiers" is met; making either node an either/or would trade away the main feature). Field Instructors needs one small mechanic: a capacity `masteryBonus` in `CAPACITY_INFO` (+15 per rank) read by `masteryGain` (`src/meta/mastery.ts`), about 15 lines. It is visible before ETH-088 (the Mastery bar in the Guild Hall climbs), which also stops Tier III from being a single dead node. Applies to the end-of-run bonus only, not per-member XP, so the 100/75/50/25 shares are untouched.

Out of scope (new mechanics, later): a recruit-quality node (Tavern), a fourth berth (Library), ghost or veteran jobs (Ossuary, Tavern). Row 8 and beyond stay empty; a later item adds them.

### 4. Costs and pacing

| Tier | Guild Hall renown (cheapest-first, pick-one counts its cheapest) | Fresh runs | Progressed runs |
|---|---|---|---|
| I (rows 1-3) | about 9,350 | 26 | 20 |
| II (rows 4-6) | about 16,750 more | to 73.5 cumulative | about 55 |
| III (row 7) | 4,500 + 8,550 = 13,050 more | to about 110 cumulative | about 83 |

- Tier III opens when the Tier II gate is open **and** half of the 15 node slots (8 in Tier I, 7 in Tier II; a pick-one group counts once; ranks count in proportion) are bought: about run 35 to 45 fresh, after Tier I (26 runs) and the cheap half of Tier II. Then the charter (bottom floor, floors 6 to 10, progressed x3 wins about 40 to 47%) takes one to several attempts. So **Training Grounds is realistically bought about run 50 to 60 fresh, 38 to 45 progressed.** The talent trees therefore arrive well after the Tier I and II milestones; Mastery XP banks meanwhile, so nothing is lost, but it is slow for the main M4 feature (question 2).
- `--pacing` needs no code change: it already walks every `building` and `tierBand`; it will print "band 3 done after N runs". Run it once on the built branch at both incomes and quote the lines in the PR. Its note that tier quests are assumed met still holds.
- `DIFFICULTY_PHILOSOPHY.md` §9.3 says both tiers done at run 45 to 75; Tier III is new scope, so add one line there (Tier III about runs 75 to 110) in the same change, as CLAUDE.md asks.

### 5. Text

- **Quest** `name`: The Founding Charter. `description`: "The guild's founding company went to the very bottom of the dungeon and never came back, and their charter went with them. Find it on the lowest floor, carry it, and walk back out of the dungeon with it, and the hall will open its training yard. If its bearer falls, the contract is no longer complete." `hint`: "A guild writ to bring the founders' charter back from the lowest floor and open the training yard." `openedText`: "you brought the founders' charter home".
- **Item** `Founding charter`: "A flat bronze case holding the hall's first charter, its seal worn smooth. The founders carried it to the lowest floor and it was never seen again. It is never dropped." hint: "A bronze charter case lying on the lowest floor."
- **Node** descriptions as in sections 2 and 3, plus Field Instructors: "Veterans of the hall coach every company on what it learned below. The class Mastery bonus you earn at the end of a run is 15% larger per rank, up to 3 ranks. It adds to the end-of-run bonus only, not to the XP each adventurer earns. Each rank costs more than the one before."
- **Log / run summary:** the existing unlock line ("Guild Hall Tier III open: you brought the founders' charter home") comes from `openedText` and the gate's `name: 'Guild Hall Tier III'`; no new log code. Codex: contract and item entries are automatic from the defs; the divider's tooltip reuses `UPGRADE_HELP.tiers`.

### 6. Tests and checks

- `test/meta/guildHall.test.ts`: a *Tier III and The Founding Charter* block mirroring Tier II: row 7 stays locked however rich the player is; opens on a retreat or victory with the quest done, not on a wipe; the quest is not offered while Tier II is closed or under half bought; the gate text names it.
- A content test: the quest is a no-depth `recover` of a `relic`, and `checkBuildingQuests` and `checkUpgradeTrees` pass. Update `test/content/upgrades.test.ts` line 219 ("two tiers of three rows") to three gates.
- An end-to-end test like *The Long Muster end-to-end*: the charter is placed on the bottom floor of a hand-built dungeon and the quest completes on carrying it out.
- Field Instructors: `masteryGain` bonus grows 15% a rank, per-member XP and shares unchanged, zero ranks changes nothing.
- A test that `upgrade.training_grounds` exists, has one rank, and shares no `exclusiveGroup` (the ETH-088 contract).
- **T0 identity (20 seeds):** a fresh profile cannot reach Tier III (it needs Tier II open), so 0 hash diffs; the new item and contract are quest-only and not in loot tables. Plus a short smoke run with Tier III owned.
- `npm run check`, then `--pacing` at both incomes.

### 7. Files to change

| File | Change | Size |
|---|---|---|
| `src/content/town/guildHall.ts` | row constant, third `tierGates` entry, two nodes | +45 lines |
| `src/content/buildingQuests.ts` | item and contract | +40 lines |
| `src/content/upgrades.ts` | `masteryBonus` capacity; empty-grants allowance for Training Grounds | +10 lines |
| `src/meta/mastery.ts` | apply `masteryBonus` to the run-end bonus | +10 lines |
| `test/meta/guildHall.test.ts`, `test/content/upgrades.test.ts` | tests above | +120 lines |
| `docs/DIFFICULTY_PHILOSOPHY.md` §9.3, `backlog/INDEX.md`, this item | pacing line, status | small |

The UI needs no change (rows, tiers and gate dividers are drawn from the data). `guildHall.ts` goes from 347 to about 390 lines; no split needed.

### 8. Open questions for Nate

1. **Quest objective.** *The Founding Charter* recovers a relic from the **bottom floor** because every fixed floor breaks a check (`depth.min` is 6 and the Long Muster already asks for 6). Recommendation: approve this. Alternatives: a `count` objective (for example kill 40 monsters) or a deeper minimum dungeon. Also optional: make `checkQuestDepths` treat a no-depth recover as the dungeon's `depth.max`, so ordering is still checked; recommend leaving that alone.
2. **When talent trees arrive.** With the default 50% share, Training Grounds lands around run 50 to 60 for a fresh player (38 to 45 progressed). If that is too late for the headline M4 feature, set the quest's `offerAt` to 0.4, or cut Training Grounds to about 3,000 Renown. Recommendation: keep 50% and 4,500 for consistency, and judge it after ETH-088 is playable.
3. **Training Grounds before ETH-088.** Visible and buyable with the "arrives in a later update" sentence (recommended), or hide Tier III until ETH-088.
4. **Field Instructors.** Include the Mastery-bonus node (recommended, needs the small `masteryBonus` capacity), or ship Tier III with Training Grounds alone (smaller, but a one-node tier).
5. **Price and reward.** Training Grounds 4,500; Field Instructors 1,800 x1.5; quest pays 500 Renown. Recommendation: as written.
6. **How Training Grounds gets past the schema** with no grant: empty `grants` allowed for it (recommended), or a placeholder `unlock` of a `feature.*` id. Builder's call unless Nate prefers one.

## Notes
- Gemini's ETH-088 reads only the node id. Keep the id stable.

## Log
- 2026-12-04: Created from the M4 plan with Nate, so ETH-088 has its gate.
- 2026-12-04: Started (wave 2 of M4), branch `eth-207-guild-hall-tier-three`. A Sonnet agent writes the spec first for Nate's spec gate.
