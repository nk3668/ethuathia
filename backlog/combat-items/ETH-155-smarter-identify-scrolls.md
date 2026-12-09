---
id: ETH-155
title: Smarter Scroll of Identify use: better targets, optionally skip consumables
type: feature
status: done
priority: P2
milestone: M5
epic: combat-items
size: S
depends_on: [ETH-147]
created: 2026-11-24
updated: 2026-12-08
---

## Summary
Since ETH-147, known-type potions and scrolls stay unidentified until their blessing is known. So
the baseline reads Scrolls of Identify more often. It can also spend one on another stack of
Identify scrolls, or even on its own remaining stack. This item makes it pick targets in a sensible
order, and lets a rule or doctrine skip consumables when identifying.

## Why
The ETH-147 agent found this. A competent idle player wouldn't waste an Identify scroll on a stack
of Identify scrolls, or on a plain potion while unknown gear waits (`CLAUDE.md` §1 "Idle decisions
matter", §5.3).

## Acceptance criteria
- [x] **Target order for the baseline:**
  1. unidentified gear the adventurer wears or could wear, weighted by `hiddenGearMargin` (ETH-142);
  2. consumables whose type is unknown;
  3. consumables whose type is known.

  It never targets another Identify stack, or its own, while any other target exists.
- [x] A rule parameter or doctrine option ("identify: gear only") skips consumables. It has Library
      text, a Codex entry and a tooltip.
- [x] The trace says which item was chosen and why, e.g. "identifying the unknown boots: they may be
      worth wearing".
- [x] Sim tests on a fixed seed with a hand-built inventory cover the target order and the skip
      option.
- [x] A T1 compare (50 seeds) for party 1 and party 4. `npm run check` passes.

## Notes
- Filed from ETH-147's out-of-scope ideas 3 and 4 (Nate approved, 2026-11-24).

## Log
- 2026-11-24: Created (Nate approved filing).
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: Started (in-progress). Spec and questions written.
- 2026-12-08: Nate approved all four recommendations (see Answers). Building.

## Spec

### Current behavior
- The baseline rule `act.use_identify` (`ITEMS_BASELINE_LOOT`, `src/sim/items/rules.ts:515-520`, action at `rules.ts:426-442`) reads a known Scroll of Identify when any worn item, or any pack item other than the scroll's own pack index, is unidentified. It never looks at which item will be hit.
- The target is picked later, inside the effect: `EFFECT_IDENTIFY` (`src/sim/items/effects.ts:136-165`) takes unidentified worn gear first, then unidentified pack gear, then every other unidentified pack item in pack order. Pack order is arbitrary, so an unknown-type potion, a known-type potion and another stack of Identify scrolls (which is `identified: false` when its blessing is hidden, ETH-147) compete by position. `i !== scrollIdx` in the action excludes only the stack being read, not a second Identify stack.
- `canIdentifyFirst` (`src/sim/items/equipment.ts:339-342`) makes `act.equip_upgrade` wait while a known Identify scroll is carried.
- `hiddenGearMargin(def, depth)` (`src/sim/items/hiddenValue.ts:49`) is used only by the equip gate (`equipment.ts:372`), not by identification.

### Target order (one shared function)
New `identifyCandidates(state, actor, opts)` in `src/sim/items/identifyTargets.ts`, used by BOTH the action (to decide whether to read, and to name the target in the trace) and `EFFECT_IDENTIFY` (to act), so they cannot disagree. Order:
1. Unidentified gear the actor wears or could wear (a pack item whose slot the actor can use, `restrictions.ts`), highest `hiddenGearMargin(def, depth)` first (the margin includes curse risk). Ties: worn before pack, then pack order.
2. Unidentified consumables whose type is unknown (`!isInstanceTypeKnown`), pack order.
3. Unidentified consumables whose type is known, larger stack first (one reading settles a whole stack's blessing split). Gear the actor cannot wear goes in this group, after the consumables.
4. Another Identify stack, last, and only when nothing else is a target (but see Q3: the action will not read for it).

Secrecy (ARCHITECTURE §11.6): the order uses only def, depth, slot and what the party knows (type known or not). Never `enchant`, `blessing`, `mix`, `affixes` or `artifact`. A contract test confirms the choice is the same whatever the unidentified items hide. A manual (possessed) read uses the same order.

### The skip option
A new habit "Gear first" (`tactic.gear_first`, `src/content/tacticsHabits.ts`) with the param `identifyGearOnly: 1`. The system already has habits as either rule rows or a parameter the baseline reads (`healBelow` via `src/sim/ai/habitParams.ts`), and habits are the per-adventurer, swap-anytime, slot-limited choices the player makes. Rule rows can't fit (the baseline rule already fires; the habit changes how it behaves), so it is a param. Add `identifyGearOnly: { min: 1, max: 1 }` to `HABIT_PARAM_LIMITS` (`src/content/tactics.ts:140`) and a reader `identifyGearOnlyOf(actor)` in `habitParams.ts`.
- Effect: steps 2-4 are dropped. With only consumables left, the action returns null and the scrolls are kept for gear. It is not exclusive with any other habit.
- Unlock: see Q2.
- Neutral state: with no unidentified gear the action says so in the trace and the baseline carries on, as every habit does (`tacticsHabits.ts` header).

### Trace text
`act.use_identify` builds its detail from the chosen target, using `itemName` (what the party sees):
- "reading a Scroll of identify on the unknown boots: they may be worth wearing"
- "reading a Scroll of identify on the cloudy red vial: its type is still unknown"
- "reading a Scroll of identify on the 3 pale vials: one reading names their blessing"
- Habit on: "(Gear first)" appended, and "Gear first: nothing unidentified to wear, keeping the scrolls" when there is no gear target.
The effect reuses the same function, so the item hit is the item named.

### Codex, tooltip, log
- Habit `description` and `hint` (Library text and tooltip) plus the Codex entry that tactics get from content (verify the Codex indexes `tactic.*`; add contract-guard coverage if not).
- `act.use_identify` `description`/`describe()` updated to name the order.
- The `itemIdentified` log line is unchanged; the AI log line is the trace above.
- Option hit counts (`optionHits.ts`) count the habit when it changes a decision.

### Save-state impact
None. No new run-state fields (the habit is a pick in `AiPart.tactics.habits`; loadouts reference tactic ids). `STATE_VERSION` stays 52.

### Tests (`test/sim/identifyTargets.test.ts`, fixed seed, hand-built inventories)
1. Order: worn unknown gear vs pack gear; two pack gear items ordered by margin (a deeper floor raises it); gear, then unknown-type potion, then known-type potion; another Identify stack chosen only when it is the sole target, and then the action does not read.
2. The scroll never targets its own remainder while any other target exists.
3. Gear the actor can't wear ranks after consumables.
4. Gear first: with unknown gear it identifies the gear; with only potions `act.use_identify` returns null and the trace says why; with the habit off, it matches the baseline order.
5. Secrecy: the same choice whatever the hidden enchant, blessing or `mix` (extend `test/sim/identifySecrecy.test.ts`).
6. Trace: detail names the item in the formats above.
7. Content: the habit validates (`habitParamProblems`), is granted by its Library node, and has a Codex entry; update the Library/tactics tests as needed.
Then `npm run check`, the T0 identity run (20 seeds, habit unowned: matches main apart from the changed target order) and the T1 compare (50 seeds, party 1 and party 4) on items identified and depth.

## Questions
1. **Where does the skip option live?** Recommendation: a new habit "Gear first", unlocked from the Library (Q2). Habits are how the player already picks per-adventurer behaviors (Quick to quaff, Curious) and cost a slot, so it is a real choice. A free Prepare toggle would be a new kind of setting. Alternative: no player option, if the new order is judged enough.
2. **Which Library node unlocks it?** Recommendation: add it to "Warden's Compendium" (tier 5, already Bodyguard and Curious, the habits about knowing and sampling unknowns), so there is no new node and no cost rebalance. Alternative: an earlier, cheaper node, since this is a mild habit. Is tier 5 too late?
3. **If the only target is another Identify stack, may the AI read?** Recommendation: no. Spending a scroll to learn another scroll's hidden blessing is rarely worth it, and it keeps scrolls for gear found later. Alternative: allow it as a last resort (the literal item text).
4. **Does "could wear" exclude gear the adventurer can't equip (class or slot restriction)?** Recommendation: yes, rank it after consumables. An unknown potion type helps the whole party; identifying boots nobody can wear mainly helps salvage value. Alternative: treat all unidentified gear alike in step 1.

### Answers (Nate, 2026-12-08)
1. A new habit "Gear first" (`tactic.gear_first`). Approved.
2. Unlocked by Warden's Compendium (tier 5): no new node, no cost change. Approved.
3. Never read Identify on another Identify stack: with only that left the AI keeps the scroll. Approved.
4. Gear the actor can't wear ranks after consumables. Approved.
- 2026-12-08: Built. `identifyCandidates` (`src/sim/items/identifyTargets.ts`) shared by `act.use_identify` and `EFFECT_IDENTIFY`; Gear first habit (`tactic.gear_first`, param `identifyGearOnly`) unlocked by Warden's Compendium. Tests: `test/sim/identifyTargets.test.ts`; Library and habit-list tests updated. `npm run check` green (2815 tests). T0 (20 seeds vs origin/main): 12 of 20 hashes differ, expected because the baseline's target order changed (a baseline AI change, so T0 is meant to fail here); per-seed metrics move by under 1% except gear equipped +14%. T1 (50 seeds): party 1 and party 4, wins, wipes, deaths and depth unchanged; gear equipped +12.6% and +13.4%; turns within 0.4%. Numbers in the PR.
- 2026-12-08: Review fixes: Gear first no longer applies to a read of everything (scope all or blessed), and when the habit holds a scroll back the rule returns a skipped note ("Gear first: nothing unidentified to wear, keeping the scrolls"), only when the plain order still had a target. Skipped results can't carry an option, so the hit count is not credited for the keep.
- 2026-12-08: Verified by the orchestrator (`npm run check` green, 2817 tests); marked done. Built by a Sonnet agent instead of Gemini (Nate: Gemini is out for a few days).
