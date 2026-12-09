---
id: ETH-130
title: Expand the enchantment pool with additional effects and triggers
type: content
status: done
priority: P3
milestone: M5
epic: combat-items
size: M
depends_on: [ETH-044]
created: 2026-11-22
updated: 2026-12-09
---

## Summary
Add more special enchantments (and any new reusable `Effect` kinds they call for) to `ENCHANTMENTS` (`src/content/enchantments.ts`) beyond ETH-044's 5 starters (Keen, Venomous, Draining, Nimble, Warding), giving weapons, armor, shields and jewelry a richer variety of stat bonuses and combat/turn triggers.

## Why
ETH-044 established the data-driven `ENCHANTMENTS` registry and domain `effectHandlers` seam specifically so expanding the enchantment pool is mostly pure data entries.

## Acceptance criteria
- [x] New special `EnchantmentDef` entries in `src/content/enchantments.ts` across weapons, armor, shields and jewelry
- [x] No new effect kinds were needed (all ten use existing effects and stats), so no new `effectHandlers` entry
- [x] All entries pass `npm run validate:content` and render cleanly in the Enchantments Codex section
- [x] Tests cover new trigger/effect behaviors and `npm run sim -- --seeds 50 --compare origin/main` checks balance impact

## Notes
- Examples to consider: flaming/frost on-hit damage, thorns (`trigger.struck`), swiftness/haste, light/sight, carry capacity, mana/Wits resonance, and gear-type-specific base profiles.

## Spec (approved)

Ten new `special` enchantments, all pure data: **no new `Effect` kind and no new trigger**. Every effect below is an
existing kind (`applyStatus`, `damage`, `pushBack`, `restoreMp`) or an existing stat, so no `SimDomain.effectHandlers`
entry and no ARCHITECTURE §11.6 guard change is needed. Each gets Codex text (the enchantment renderer lists every
registered def), a tooltip `hint`, and a log line through the existing hit/struck trigger log. All are rank 1-2
(potency = rank), `valuePerLevel` 25-40, loot weight 1-3, with a `minDepth` so they arrive after the five starters.

**Separation from affixes (ETH-045).** Affixes are ranged rolls (`rollAffixes`, tiers by depth) and already cover damage,
accuracy, armor, evasion, Max HP, Max MP, burning-on-hit, bleeding-on-hit and heal-when-struck. Enchantments are
fixed-rank named effects (Keen, Venomous, Draining, Nimble, Warding). To avoid duplicates none of the new ones uses
those stats or the burning, bleeding or struck-heal effects (`bundleKeys` would also stop such a pair sharing an item).

| Enchantment | Name | Applies to | Trigger / stat (per rank) | minDepth, weight |
|---|---|---|---|---|
| `enchant.frostbitten` | Frostbitten | weapon | `trigger.hit`: Chilled (speed x0.7) 3 turns on the target | 4, 2 |
| `enchant.sapping` | of Sapping | weapon | `trigger.hit`: Weakened (-2 damage) 3 turns on the target | 5, 2 |
| `enchant.rending` | of Rending | weapon | `trigger.hit`: Exposed (-1 armor, stacks to 2) 3 turns on the target | 6, 1 |
| `enchant.siphoning` | Siphoning | weapon | `trigger.hit`: restores 1 MP to the wielder | 4, 2 |
| `enchant.thorned` | Thorned | armor (incl. shields) | `trigger.struck`: 1 damage to the attacker | 3, 3 |
| `enchant.retort` | of Retort | shield | `trigger.struck`: pushes the attacker back 1 tile | 4, 2 |
| `enchant.windstride` | Windstride | boots | speed x1.04 | 5, 1 |
| `enchant.farsight` | of Farsight | jewelry, helm | sight +1 | 2, 3 |
| `enchant.bearing` | of Bearing | jewelry, gloves, boots | carry +4 | 2, 2 |
| `enchant.mending_hands` | of Mending Hands | jewelry | healingReceived +1 | 3, 2 |

Weapons 4, armor 2 (one shield-only), boots 1, jewelry and small gear 3: on-hit and on-struck triggers plus four
different stats. Cut candidates if fewer are wanted: Rending and Windstride.

Phase 2 work: the defs; tests (each trigger fires with the right target, stats apply, a Thorned kill is attributed and
logged, `enchantmentFits` and `specialEnchantmentsFor` fixtures); `validate:content`; a Codex render check; T0 20 seeds
with the new weights at 0 against m5-wave-5; then a smoke run with them on. Chilled, Weakened and Exposed already have
Codex entries.

## Questions

1. **Thorned and kills.** The existing `damage` effect on `trigger.struck` can kill an attacker. Recommend allowing it
   (rank 1 is 1 damage, so it only finishes weak foes) and crediting the kill to the wearer. Alternative: never lethal.
2. **Speed.** Windstride is the only enchantment touching `speed`, the most potent stat. Recommend keeping it at x1.04
   per rank, boots only, weight 1. Alternative: drop it.
3. **Carry value.** `carry` comes from Brawn at 2 per point, so +4 per rank is about two Brawn points. I will check it
   against typical loads in Phase 2; recommend +4 unless that is too small to notice.
4. **Mana on hit.** Siphoning gives 1 MP per hit and mostly helps casters. Recommend allowing it on any weapon rather
   than staves only, so a martial class's pick is not a dead roll the other way. Alternative: staves only.

## Log
- 2026-11-22: Created alongside ETH-044 per Nate's request to expand the enchantment pool later.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-09: In progress. Phase 1 spec and questions written; waiting for the go-ahead before building.
- 2026-12-09: Nate approved every recommendation. Answers: (1) Thorned can kill, and the kill is credited to the wearer;
  (2) Windstride stays at x1.04 per rank, boots only, weight 1; (3) Bearing is carry +4 per rank; (4) Siphoning fits any weapon.
- 2026-12-09: Built. All ten enchantments are data in `src/content/enchantments.ts`. One sim change, in
  `src/sim/combat/strike.ts`: when a struck effect (Thorned) drops an attacker who is not in the party, `killActor` credits
  the wearer (kill event, XP, trophies); without it the foe was reaped with no killer. Tests in
  `test/sim/moreEnchantments.test.ts` (content fits and depth, no overlap with affix effects, stats, the three on-hit
  statuses, Siphoning MP, Thorned damage and kill credit, Retort push); the kill test fails without the strike change.
  `npm run check` green (`runSummary` timed out under load once and passes alone), `validate:content` clean.
  T0, 20 seeds against m5-wave-5 with the ten new weights at 0: all rows identical, no spawn change, all 20 state hashes
  match. Smoke run with them on (20 seeds, same compare): no errors, 0 wipes both sides, banked renown 1316.3 to 1316.8,
  kills 224.2 to 224.8, run turns +0.5%, items picked up equal; 17 of 20 seeds end differently, as expected once new
  entries roll. Not tuned: weights and depths wait for ETH-166's balance pass. Thorned also fires on ranged hits (the
  struck trigger does not know range); noted rather than special-cased.
- 2026-12-09: Review fix: Thorned and Retort answer only a melee attacker. New optional `adjacentOnly` field on a bundle
  trigger (`Trigger` in `src/content/bundles.ts`, schema included): `fireTrigger` skips such a trigger unless the other
  party is on the same floor within one tile. Reusable by any trigger; the Codex bundle text reads "When struck in melee".
  It adds no `Effect` kind, `ItemPropertyKind` or range config, so the ARCHITECTURE section 11.6 guards need no extension.
  The earlier note that Thorned fires on ranged hits no longer applies. Tests: a ranged hit (distance 4) triggers neither,
  an adjacent hit triggers both. `npm run check` green (soak, workerHost and runSummary timed out under load and pass alone);
  T0 20 seeds with the ten weights at 0 still identical, all state hashes match. Status stays in-progress until merge.
- 2026-12-09: Merged into m5-wave-5 (PR #219). Done.
