---
id: ETH-042
title: Monster families and the new monster actions (foundation for the stratum rosters)
type: feature
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-040, ETH-065, ETH-117, ETH-228]
created: 2026-11-17
updated: 2026-12-08
---

## Summary
Monsters belong to families (vermin, mossfolk, delvers, restless dead…), and the monster AI learns
the new kinds of ability the M5 roster needs: slow, blind, an accuracy debuff, area damage and a
shield ward. Two of today's plain-bolt casters are re-themed. The stratum rosters themselves are
built in ETH-235, ETH-236 and ETH-237.

## Why
Floors feel distinct and the Codex groups well (`CLAUDE.md` §6, Floor variety). Nate's variety
rule (2026-12-08): monster abilities are thematic, not a generic bolt everywhere, and many monsters
have no ability at all. The design is on the M5 design page, `docs/design/m5-foes.html`.

## Acceptance criteria
- [ ] Family is data on every monster def, validated at load time, and every existing monster gets
      the family the design page gives it.
- [ ] A stratum ecology (ETH-229) can weight families, using the existing tag-weight mechanism.
- [ ] Monster AI role actions for the new ability kinds: hex a foe (slow, blind, accuracy debuff),
      blast an area, and ward an ally. Each uses ETH-228's MP and cooldowns, names its ability tags,
      logs a line and shows in the AI trace.
- [ ] Re-theme two plain-bolt casters (Nate, 2026-12-08): the Lantern cap becomes a dazzler (a
      short blind, no damage) and the Shroudweaver a slower (a chill that slows one adventurer). The
      Mire toad and Tarn spitter stay plain ranged attackers.
- [ ] The Codex groups monsters by family, and each family has a short Codex entry.
- [ ] Sim tests with a fixed seed and hand-built maps for each new role action. T0 identity (20 seeds)
      with the re-themes switched off; smoke run with them on.

## Notes
- Split from the original ETH-042 on 2026-12-08 (Nate): this item is the foundation, and one item
  per stratum adds its theme and new monsters.
- No new monsters here; the families only re-label and weight existing ones.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: wave 2. Floor themes are now strata themes (ETH-229, 3-4 floors each); this item adds the Old Delve's three themes and the new casters and special-ability monsters Nate asked for. Depends on ETH-228 and ETH-229.
- 2026-12-08: Nate approved the M5 design page and asked to split this item. It is now the foundation (families, the new role actions, two re-themed casters); the three strata's themes and new monsters moved to ETH-235, ETH-236 and ETH-237. ETH-229 dropped from `depends_on`.
