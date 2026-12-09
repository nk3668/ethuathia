---
id: ETH-054
title: Food as consumables that grant short-term buffs
type: feature
status: done
priority: P2
milestone: M5
epic: combat-items
size: M
depends_on: [ETH-043, ETH-057]
created: 2026-11-17
updated: 2026-12-09
---

## Summary
Food items found in the dungeon (or bought in town) that grant a short-term buff when eaten, such as faster regeneration, extra damage or resistance. There is **no hunger meter and no starvation**: food is always optional.

## Why
Adds a small, readable consumable layer without the chore of managing hunger. See `CLAUDE.md` §5.3 (Inventory) and §6 (Omens: Ravenous).

## Acceptance criteria
- [x] Food defs in `src/content/` with a buff (a bundle of modifiers) and a duration in turns, validated at load time
- [x] Eating applies a timed status, shown on the party card with a tooltip and remaining turns; eating logs a message
- [x] Adventurers never take a penalty for not eating
- [x] Food buffs of different effect types stack. Eating food with an effect type the adventurer already has refreshes that buff (the time renewed to the longer of the two, and the stronger value kept) instead of stacking it. The tooltip says this
- [x] A rule action `eat best food` and a baseline behavior (eat before a known fight, e.g. a mini-boss or a unique in sight)
- [x] Codex entries for each food

## Notes
- Buffs use the existing modifier and trigger bundles (`docs/ARCHITECTURE.md` §2.2), the same as other statuses.
- Stacking (decided): each food buff has an effect type (e.g. regeneration, damage, fire resistance). Different types stack; the same type doesn't. The AI shouldn't eat a food whose type is already active unless that buff is about to run out.
- The Ravenous Omen is redefined around food buffs in ETH-053.

## Log
- 2026-11-17: Created. The player wants food only for short-term buffs, with no hunger or starvation.
- 2026-11-17: Stacking decided: different effect types stack, the same type refreshes instead.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-09: Started (M5 Wave 4, branch `eth-054-food-buffs`). Spec written; waiting on the orchestrator's answers to the questions below.
- 2026-12-09: Nate answered the questions (see Answers); Phase 2 built.

## Spec

**What already exists.** `ITEM_TRAIL_BISCUIT` (loot, instant heal 2) and `ITEM_FIELD_RATION` (issued by the Guild Hall, applies `status.regenerating` for 10 turns) are `category: 'food'` (ETH-187). `ACT_EAT_RATION` and `cond.hurt_calm` in `src/sim/items/rules.ts` eat a ration when hurt with no threat in sight (`ITEMS_BASELINE_RECOVER`). `applyStatus` (`src/sim/stats/statuses.ts`) already implements same-`group` stacking: `refresh` keeps `max(remaining, new)` turns and the higher `potency`, and different groups stack. Food is always identified (`identify.ts`), so the hidden-information guards (ARCHITECTURE §11.6) do not apply. The biscuit, the ration and `act.eat_ration` stay untouched.

**Effect types and statuses** (`src/content/foodStatuses.ts`, new). One status per effect type, `stacking: 'refresh'`, `harmful: false`, tag `buff`, `group` set to the effect type. A small vs large meal is the same status at a different `potency` (bundles scale by potency), so there is one status per type, not one per food.
1. Regeneration: existing `status.regenerating` (ration, potency 1).
2. Might: `status.hearty`, damage +1 per potency.
3. Armor: `status.thick_skinned`, armor +1 per potency.
4. Resolve: `status.steady_nerved`, statusResist +20 per potency.
Each description ends: "Another meal of this kind renews the time and keeps the stronger one; different kinds stack." That is the party card tooltip (the card already lists `statusViews` with turns left and the def's text).

**Food defs** (`src/content/foodItems.ts`, new, original names). All `category: 'food'`, `abilityTags: ['buff']` (plus `heal` where it heals), found as floor loot with `loot.weight`, `minDepth`, `qty`:
- Peppered jerky: Hearty x1, 60 turns; weight 4, from floor 2.
- Marrow pie: Thick-skinned x1, 60 turns; weight 3, from floor 2.
- Bitterroot chew: Steady-nerved x1, 60 turns; weight 3, from floor 3.
- Honey cake: Regenerating x2 for 8 turns (stronger than a ration's x1, so it exercises "stronger kept"); weight 2, from floor 4.
- Hunter's feast (rare, from floor 5, weight 1): Hearty x2 and Thick-skinned x1, 60 turns (different types stack inside one meal).
Numbers are tunables for the M5 balance capstone (ETH-166).

**Stacking.** No engine change: the rule is `applyStatus` with the shared `group`. Tests pin that a weaker, longer meal never lowers potency. The AC's "duration reset" is read as the engine's `max(remaining, new)` (Question 3).

**Eating.** The existing `use` request handles food (verb "eats", `itemUsed` and `statusApplied` log lines, e.g. "is Hearty (60 turns)" and "again, refreshed"). I add an eat-flavoured log line only if the current text reads wrongly for food.

**Rule action `act.eat_best_food`** (new, `src/sim/items/foodRules.ts`, split from `rules.ts`, which is 534 lines). Picks the best known `buff`-tagged food in the pack via `bestItemByTag(ctx, 'buff', undefined, filter)`. The filter drops any food whose every buff type is already active with more than `FOOD_REFRESH_TURNS` (5) turns left at equal or higher potency; a food that would only renew a buff about to run out, or raise a weaker one, is allowed. Ranking: total potency x turns. If nothing qualifies the rule is not valid and the trace says why. Trace example: "eating peppered jerky before the Ash Warden (Hearty, 60 turns)".

**Baseline "eat before a known fight"**: new `cond.tough_foe_sighted` and `ITEMS_BASELINE_PREFIGHT`, spliced into `BASELINE_RULES` (`ai/engine.ts`) right after `ITEMS_BASELINE_RECOVER`, so after flee and adjacent-fight rules have had their say. True when a visible threat (`visibleThreats`) is at distance 2 or more (never a turn spent next to a blow) and is "tough". The sim has no mini-boss or unique flag yet (mini-boss hooks in `src/sim/registries.ts` are empty until ETH-041), so "tough" is content-driven: danger at or above `TOUGH_FOE_DANGER`, or it carries elite or other monster templates, or it is `handPlaced`, or its max HP is at least 2x the actor's. Mini-bosses and uniques satisfy this when they land, so no rewrite. Not wired to the Library here.

**Tactics and tags.** Food declares `buff`, so tag-based options reach it with no class or item named (a Healer's "buffs first", `act.use_ability` with tag `buff`). The same active-type filter goes into `itemSources` for food so a Healer never double-eats; a test covers it. The potion habits (Quick to quaff, Sparing with potions) are HP thresholds for healing and do not apply to food. No new habit here.

**Never a penalty.** No timer, hunger stat or event. A test pins that a run with food in the pack and none eaten leaves every stat equal to a run with no food.

**Codex.** Item entries derive from the def (`renderers/item.tsx`, "Hearty for 60 turns"); statuses already have a renderer. Discovery marks come from pickup and `statusApplied`. I extend the loot reachability check (ETH-143) and the codex sweep in `test/ui/codex.test.tsx` if they do not already iterate the registries, and add a Codex note on the food category: never required, no penalty for not eating.

**Where food spawns.** Floor loot only (entries above). Not in scope: merchants, town purchase ("bought in town": out, rations stay Guild Hall-issued), monster drops. Adding loot entries changes every seed's loot table totals, so floor loot moves (never layouts; the loot RNG is separate). A bit-identical T0 is therefore only possible with the food weights at 0 (Question 4).

**Ravenous (ETH-053), kept possible.** Every food reaches the sim through one `use` path with `applyStatus` effects, so a later Omen can scale `turns` and `potency` for `category === 'food'` there without touching defs. I add no dead hook now, only a note in `docs/ARCHITECTURE.md` next to the item-use text.

**Save state.** No new `RunState` or meta field: statuses and inventory already serialize, defs are content, `ActiveStatus` is unchanged. **No `STATE_VERSION` bump** (stays 52), no migration.

**Files.** New: `src/content/foodStatuses.ts`, `src/content/foodItems.ts`, `src/sim/items/foodRules.ts`, `test/sim/foodBuffs.test.ts`. Edited: content barrels (`index.ts`, `items.ts`, `statuses.ts`), `src/sim/ai/engine.ts` (splice), `src/sim/ai/abilities.ts` (active-type filter), `docs/ARCHITECTURE.md` and CLAUDE.md §5.3 (one line each), `backlog/INDEX.md`, this file.

**Tests** (`test/sim/foodBuffs.test.ts`, fixed seed, hand-built map): (1) content: every food has a `buff` or `heal` tag, status refs resolve, each has an effect type. (2) stacking: different types stack; same type refreshes (turns = max, potency = max, weaker never downgrades), shared across two foods. (3) AI: eats jerky when a tough foe is in sight at distance 4; not when the foe is adjacent, not tough, or out of sight; not with 40 turns of Hearty left; yes with 3 left; picks the stronger of two foods; a Healer does not double-eat. (4) no penalty for not eating. (5) loot places each food at its minDepth and never above. (6) party card tooltip has the stacking sentence; eat and refresh log lines. Then `npm run check`, a T0 identity run with food weights 0, and a short `npm run sim -- --seeds 5` smoke with food on.

## Questions

1. **What is a "known fight" before mini-bosses and uniques exist?** Proposed: the content-driven "tough foe" test above, which works today and covers mini-bosses and uniques later. Alternative: wait for ETH-041 (then the AC is untestable now). Recommendation: content-driven; tune `TOUGH_FOE_DANGER` in ETH-166.
2. **One status per effect type with potency for small vs large (proposed), or one status per food?** The first needs no new state and keeps the Codex short; the second reads more flavourfully but cannot use "stronger value kept" through potency. Recommendation: one per type, no `STATE_VERSION` bump.
3. **"Duration reset" vs the engine's `max(remaining, new)`?** The engine never shortens a buff, which I think is the intent. Recommendation: keep it and amend the AC to "renewed to the longer of the two".
4. **Loot-table change and the identity check.** New food loot moves every seed's floor loot, so a bit-identical T0 only works with food weights at 0. Recommendation: identity run with weights 0, then a smoke run with them on, real tuning in ETH-166. Or would you rather food use a separate small loot roll so existing loot never moves, at the cost of a second table?

## Answers (Nate, 2026-12-09)
1. Content-driven "tough foe" test as proposed; `TOUGH_FOE_DANGER` is a tunable for ETH-166.
2. One status per effect type, with potency for small vs large. Cheap extra types welcome if they fit existing modifiers; anything needing new mechanics becomes an off-story follow-up idea.
3. Keep the engine's "renewed to the longer of the two"; acceptance criterion reworded.
4. Shared loot table. T0 identity with the food weights out of play, smoke run with food on, tuning in ETH-166.

## Phase 2 notes
- Built five effect types (the four above plus Light-footed, +2 evasion, via `saffron flatbread`). Six new foods: peppered jerky, marrow pie, bitterroot chew, saffron flatbread, honey cake, hunter's feast.
- `act.eat_best_food` and `cond.tough_foe_sighted` are registered through the items domain (`src/sim/items/foodRules.ts`); pure helpers are in `foodState.ts`. The toughness test is relative to the floor (review fix): the foe's peak danger at least `TOUGH_FOE_DANGER_MARGIN` (2) above the floor's Danger.
- The "already running" filter applies only to the `buff` tag, so the existing heal-tag logic (rations, `isWounded`) is unchanged.

- 2026-12-09: Built. npm run check green (2850 tests; soak, workerHost and runSummary rerun alone after load timeouts). T0 (20 seeds, food loot out of play, vs m5-wave-4): every metric identical, but all 20 state hashes differ because the baseline gained a rule and the saved intent holds the rule index. Smoke (10 seeds, food on): win rate 100% to 80%, 2 poison deaths (0 before); the new food dilutes the loot table (fewer potions), for ETH-166 to tune. Status stays in-progress until review.
- 2026-12-09: Review fixes: the tough-foe test is relative to the floor (peak danger at least TOUGH_FOE_DANGER_MARGIN = 2 above the floor's Danger); Healer double-eat test added. T0 proof: with food loot at minDepth 99 and the pre-fight rule not spliced in, 20 of 20 seeds end with identical state hashes vs m5-wave-4, so the earlier hash diffs came only from the added baseline rule (the saved intent holds the rule index). Smoke split (10 seeds, vs base 100% win, 0 deaths, 226.2 kills): food loot on and rule off 90% win, 1 death, 199.0 kills; both on 90% win, 1 death, 218.4 kills. The drop comes from the loot shift, not the eating rule; tuning is ETH-166. Done.
- 2026-12-09: Off-story ideas for follow-ups: an XP-bonus food type (needs a new modifier source), Library habits or tactics for food and player access to the tough-foe condition, buying food in town or from merchants, a Ravenous hook at the food use path, an explicit boss flag for mini-bosses and uniques (ETH-041/052).
