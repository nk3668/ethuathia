---
id: ETH-088
title: Talent tree engine: three trees per class and a build per adventurer
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-087, ETH-037, ETH-086, ETH-207]
assignee: antigravity
created: 2026-11-18
updated: 2026-12-04
---

## Summary
The capability for class talents: each class has three named trees, every adventurer of that class spends the full Mastery point budget on their own build, and builds are free to redo between runs. This item builds the engine and its UI; populating each class's talents is separate work.

## Why
Lets two adventurers of the same class play differently (e.g. a damage Vanguard and a tank Vanguard). Decided with Nate on 2026-11-24. See `CLAUDE.md` §4 (Class Mastery and talents).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate). The rules and the sample class (the Vanguard draft for ETH-200) are on the M4 class design page, [`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)
- [ ] Talent nodes are content: skills and bonuses (starting level, damage, mitigation, starting weapon, ...); nodes can have several ranks; a node can grant an ability from the ability engine (ETH-037)
- [ ] Mixing trees is allowed; deeper nodes need a number of points already spent in that tree; each tree ends in a capstone. Approved rules (Nate, 2026-12-04): rows open at **0 / 4 / 8 / 13 / 20 points** spent in the tree, so a 40-point build reaches exactly one capstone; **row 3 of each tree is a pick-one** of two nodes; node kinds are ability, upgrade (ranks that improve an ability), passive (ranks of small bonuses) and capstone.
- [ ] Each adventurer record stores its build, with a migration; random recruits get the class's default build
- [ ] Named builds can be saved and applied on the Prepare screen, stored in the adventurer-build records of saved loadouts (ETH-164); rebuilding is free between runs and never possible during one
- [ ] An adventurer spends up to 40 points across the three trees, which hold about 80. Each Mastery level past 40 gives **+1 max HP** to every adventurer of the class, with no cap (Nate, 2026-12-04)
- [ ] Every node has Codex and tooltip text
- [ ] Talent trees are opened through the town (Nate, 2026-11-24; placement decided 2026-12-04): this item **adds** the Guild Hall Tier I node *Training Grounds*, and the talent screen opens once it is owned. The node stays out of the tree until this item lands, so there is no hide flag. Its exact definition is under Seams. Mastery XP banks before then, and the points wait.
- [ ] The harness can field a talent build per member (ETH-146 needs it)

## Seams with other items
Gemini (Antigravity) builds this item, its second in M4 after ETH-199, and writes its spec for Nate to approve. Start once ETH-037 (the ability engine) and ETH-207 (Field Instructors, which settles the Training Grounds placement) have merged.
- **Owns:**
  - a talent content kind and registry, separate from `UPGRADES`. The town engine's shapes are a good model (row and column, `requires`, ranks, bundle grants), but tree-depth gates count points spent in the tree, not milestones, and the state is per adventurer, not the global `profile.upgrades`
  - points from Mastery (`masteryPoints`, `src/meta/mastery.ts`): the 40-point budget, tree-depth gates, ranks, capstones, and the small repeatable bonuses past 40
  - the build on `AdventurerRecord` (`src/meta/slices/adventurers.ts`, slice v2 → v3 with a migration), and talents on `AdventurerConfig` (`src/sim/state.ts`), turned into bundles and ability grants at run start (a `STATE_VERSION` bump; README Workflow 6 if another item bumps at the same time). Party bundles (`partyBundles`) attach to every member, so this needs its own per-adventurer path.
  - loadouts: the `talents` field already exists (`src/meta/slices/loadouts.ts`, ETH-164). Make `applyAdventurerBuild` (`src/meta/loadouts.ts`) apply it, and replace the three UI spots that write `{}` (`src/ui/tactics/BuildBar.tsx`, `src/ui/tactics/TacticsPanel.tsx`, `src/ui/prepare/components/TacticsPanel.tsx`)
  - the tree UI: split a shared presentational graph component out of `src/ui/town/UpgradeTree.tsx` (layout, edges, "or" marks, rank badges) and use it for both. The town trees must look and behave the same afterwards.
  - default builds per class, used by random recruits
  - a harness flag for a build per member, in the same five places as the tactics flags: a parser in `tools/headless/tacticsArgs.ts`, a `SimArgs`/`RunArgs` field, a layer like `setupTactics`, `compareFlags.ts` (so `--compare` passes it on) and the `tacticsSweep.ts` exclusions
- **Talent nodes that grant an ability** name it by id from ETH-037's ability registry.
- **Gate and the Training Grounds node:** the talent screen opens once `upgrade.training_grounds` is owned. This item adds that node to `src/content/town/guildHall.ts`. Nate settled the definition (2026-12-04), so copy it and do not retune:
  - id `upgrade.training_grounds`; Guild Hall Tier I, **row 3, column 3** (ETH-207 adds the fourth column, with Field Instructors at row 2, column 3); cost **1,500 Renown**; one rank; tags `['party', 'capability']`; no `requires`; no pick-one group.
  - grant `{ kind: 'capacity', key: 'talentTrees', amount: 1 }`, because the schema needs a grant. Add a `talentTrees` entry to `CAPACITY_INFO` ("Talent trees": "Whether the class talent trees are open") and gate on `capacity(profile, 'talentTrees', 0) > 0`.
  - description: "A yard behind the hall where veterans drill the young. Opens the class talent trees: every adventurer of a class spends that class's Mastery points on their own build. Mastery XP already banks from every run, so points saved up are waiting."
  - check that `checkUpgradeTrees` and the Guild Hall tree tests still pass, and run `--pacing` (Tier I grows by 1,500 Renown, about 4 fresh runs).
- **Content:** this item may ship the Vanguard sample trees from stage 1 of the M4 class design page (`docs/design/m4-classes.html`) to exercise the engine and UI. ETH-200 owns the final Vanguard trees; ETH-201 to ETH-204 the others.
- **Must not touch:** the ability engine (`src/sim/ai/abilities.ts`, the ability kind) or the statuses beyond using them.

## Notes
Decided (Nate, 2026-12-04): **40 points across all three trees**, and the trees hold about 80, so a build fills roughly one tree and part of another. Simple classes may have fewer, bigger nodes; complex classes more, smaller ones. The per-class trees are content items ETH-200 to ETH-204.

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-24: Rewritten from the progression discussion with Nate: three trees per class, a full budget per adventurer, ranks, capstones, free rebuilds. Engine first; talents populated later.
- 2026-11-25: Linked to the M3 tactics design (ability tags, saved loadouts).
- 2026-12-04: M4 planning with Nate: 40 points across all three trees (trees hold ~80, levels past 40 give repeatable bonuses); nodes can grant abilities; trees content is ETH-200 to ETH-204.
- 2026-12-04: Nate approved the talent rules on the design page: gates 0/4/8/13/20 (one capstone per build), a pick-one row 3 per tree, and +1 max HP per Mastery level past 40.
- 2026-12-04: Assigned to Gemini (Antigravity), its second M4 item after ETH-199 (Nate). Added the seams, the harness criterion (moved from ETH-146), and a dependency on ETH-207, which adds *Training Grounds*.
- 2026-12-04: ETH-207 shrank (Nate): no Guild Hall Tier III. This item now adds the Tier I node Training Grounds (definition under Seams) and no longer waits on a Tier III.
