---
id: ETH-088
title: Talent tree engine: three trees per class and a build per adventurer
type: feature
status: done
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
- [x] Spec reviewed by Nate before building (spec gate). The rules and the sample class (the Vanguard draft for ETH-200) are on the M4 class design page, [`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)
- [x] Talent nodes are content: skills and bonuses (starting level, damage, mitigation, starting weapon, ...); nodes can have several ranks; a node can grant an ability from the ability engine (ETH-037)
- [x] Mixing trees is allowed; deeper nodes need a number of points already spent in that tree; each tree ends in a capstone. Approved rules (Nate, 2026-12-04): rows open at **0 / 4 / 8 / 13 / 20 points** spent in the tree, so a 40-point build reaches exactly one capstone; **row 3 of each tree is a pick-one** of two nodes; node kinds are ability, upgrade (ranks that improve an ability), passive (ranks of small bonuses) and capstone.
- [x] Each adventurer record stores its build, with a migration; random recruits get the class's default build
- [x] Named builds can be saved and applied on the Prepare screen, stored in the adventurer-build records of saved loadouts (ETH-164); rebuilding is free between runs and never possible during one
- [x] An adventurer spends up to 40 points across the three trees, which hold about 80. Each Mastery level past 40 gives **+1 max HP** to every adventurer of the class, with no cap (Nate, 2026-12-04)
- [x] Every node has Codex and tooltip text
- [x] Talent trees are opened through the town (Nate, 2026-11-24; placement decided 2026-12-04): this item **adds** the Guild Hall Tier I node *Training Grounds*, and the talent screen opens once it is owned. The node stays out of the tree until this item lands, so there is no hide flag. Its exact definition is under Seams. Mastery XP banks before then, and the points wait.
- [x] The harness can field a talent build per member (ETH-146 needs it)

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

## Spec (draft for Nate)

Read against `main` at `b5266f8` (after ETH-182, ETH-199, ETH-207, ETH-208 and ETH-037 merged; `STATE_VERSION` is 43). Nothing below is built yet. "The design page" is [`docs/design/m4-classes.html`](../../docs/design/m4-classes.html).

### Spec decisions (Nate, 2026-12-04)
- **Approved as drafted** with all 6 default answers confirmed:
  1. Ship an engine-native subset of `docs/design/m4-classes.html`'s Vanguard sample trees (`Bulwark`, `Warlord`, `Breaker`, 78 spendable points, 12 sample abilities, 40-step default build) using existing ETH-037/ETH-199/ETH-088 primitives (ETH-200 completes/refines Vanguard content and ETH-209 adds Banner ground zones).
  2. Extend `ResolvedAbility` (`src/sim/abilities/state.ts`) now with flat/percent `abilityMod` modifiers for `strike` accuracy/damage and `effect` amount/turns/potency alongside `{ range, radius, cooldown, mp }`.
  3. Untouched chosen-class Prepare slots descend with `defaultTalentBuild(classId, budget)` once *Training Grounds* is owned and class Mastery > 0 (matching `classTactics`).
  4. Mastery overflow (`+1 max HP` per level > 40) applies automatically to every adventurer of that class once Mastery exceeds 40 (not gated behind *Training Grounds*).
  5. Place inline tabbed `TalentsPanel` in `Loadout & tactics` column (`column: 'loadout', order: 10`, gated by `ownsTalentTrees(profile)`), reusing an extracted `<NodeTree />` from `src/ui/town/UpgradeTree.tsx`.
  6. Allow `--talents ...` alongside `--tactics-sweep`; conflict only if `--party-sweep` is combined with multi-slot semicolon `--talents`.

### 1. Talent content kinds & registries (`src/content/talents.ts`)

Two new content kinds registered in `CONTENT_KINDS` (`src/content/registries.ts`); `TALENT_KIND` joins `HINT_REQUIRED_KINDS` (`'talent'`).

- **`TALENT_TREES` (`TALENT_TREE_KIND`, `'talent tree'`):**
  - Ids: `talent_tree.<class>_<slug>` (e.g. `talent_tree.vanguard_bulwark`).
  - Fields: `...defShape('talent_tree')`, `classId` (`idSchema('class')`, checked via `refs` against `CLASSES`), `order: 0 | 1 | 2` (tab order left-to-right per class).
- **`TALENTS` (`TALENT_KIND`, `'talent'`):**
  - Ids: `talent.<slug>` (e.g. `talent.thick_hide`).
  - Constants: `TALENT_ROW_GATES = [0, 4, 8, 13, 20] as const` (row 1..5 points required in that tree before spending a point in that row), `MAX_TALENT_ROWS = 5`.
  - `TalentNodeKind`: `'ability' | 'upgrade' | 'passive' | 'capstone'`.
  - Fields: `...defShape('talent')` (with required non-empty `hint`), `tree` (`idSchema('talent_tree')`), `kind: TalentNodeKind`, `row: 1..5`, `column` (`>= 0` integer), `maxRank` (whole integer `>= 1`, default `1`), `exclusiveGroup?: string` (e.g. `'talent_tree.vanguard_bulwark.row3'`), `requires?: readonly string[]` (same-tree prerequisite talent ids), `grants: readonly TalentGrant[]` (1 or more grants).
- **`TalentGrant` discriminated union (per rank):**
  1. `{ kind: 'bundle'; bundle: Bundle; scope?: 'self' | 'party' }` — stat modifiers, triggers, or effects applied to the adventurer (`scope: 'self'`, default) or the entire party (`scope: 'party'`, supporting e.g. Warlord's *Long Campaign*). Checked with `bundleSchema` and `bundleRefs`.
  2. `{ kind: 'ability'; ability: string }` — grants `ability.*` from ETH-037's `ABILITIES` at run start (`maxRank === 1` only; checked against `ABILITIES`).
  3. `{ kind: 'abilityMod'; abilities: readonly string[]; rangeAdd?: number; radiusAdd?: number; radiusByRank?: readonly number[]; cooldownAdd?: number; cooldownPct?: number; mpAdd?: number; strikeDamageAdd?: number; strikeAccuracyAdd?: number; effectAmountAdd?: number; effectAmountPct?: number; effectTurnsAdd?: number; effectTurnsByRank?: readonly number[]; statusPotencyAdd?: number }` — additive/percent adjustments applied per rank (or lookup by 1-based rank for threshold upgrades like *Wide Taunt* / *Orders Ring Out*) through `resolveAbility`. Checked against `ABILITIES`; allowed on `'upgrade'` / `'passive'` nodes (not `'ability'`/`'capstone'` grants).
- **Default class builds (`TALENT_DEFAULTS`, `defineTalentDefault`):**
  - Maps `classId -> readonly string[]` (an ordered spend sequence of up to `MASTERY_TALENT_CAP = 40` talent node ids; a ranked node appears once per rank at the step that rank is bought).
  - Random recruits and `--talents default[:N]` walk the prefix up to `budget` points so every partial budget (1..40) produces a valid build respecting row gates, `requires`, `maxRank`, and `exclusiveGroup`.
- **Content validation (`TALENT_TREE_KIND.check`, `TALENT_KIND.check`, `validateContent`):**
  - Each tree's `(classId, order)` is unique and at most 3 trees belong to a class (`order` 0, 1, 2).
  - Every talent names an existing `tree`; no two nodes in a tree share `(row, column)`.
  - `requires` are acyclic, exist in the same tree, and satisfy `req.row <= node.row` (allows horizontal same-row or vertical earlier-row dependencies).
  - Every `exclusiveGroup` has >= 2 nodes in the same tree and same row (`row === 3` by rule, enforced as single-row/single-tree), each with `maxRank === 1`.
  - `'ability'` and `'capstone'` nodes have `maxRank === 1`; every row-5 node has `kind === 'capstone'` and `requires` / row gate 20.
  - Every `TALENT_DEFAULTS` sequence replays cleanly step-by-step against the tree rules with `talentBuildProblems` returning empty.

### 2. Mastery budget, overflow & `upgrade.training_grounds`

- **`src/meta/mastery.ts`:**
  - Add constants `MASTERY_TALENT_CAP = 40` and `MASTERY_OVERFLOW_HP = 1`.
  - Update `masteryPoints(level)` from `level` to `Math.min(MASTERY_TALENT_CAP, Math.max(0, Math.floor(level)))`.
  - Add `masteryOverflowLevels(level): number` (`Math.max(0, Math.floor(level) - MASTERY_TALENT_CAP)`) and `masteryOverflowHp(level): number` (`masteryOverflowLevels(level) * MASTERY_OVERFLOW_HP`).
  - Extend `MasteryView` (`masteryOf`) with `readonly overflowHp: number` so Town (`MasteryList.tsx`) and Prepare UI display both spendable points (out of 40) and overflow HP.
- **`src/content/upgrades.ts` & `src/content/town/guildHall.ts`:**
  - Add `talentTrees: { name: 'Talent trees', about: 'Whether the class talent trees are open.' }` to `CAPACITY_INFO`.
  - Add `UPGRADE_TRAINING_GROUNDS` (`upgrade.training_grounds`) verbatim per Nate's 2026-12-04 placement decision: Guild Hall Tier I, row 3, column 3 (`tier: 3, column: 3`), `cost: { renown: 1500 }`, `requires: []`, 1 rank, no `exclusiveGroup`, `tags: ['party', 'capability']`, `grants: [{ kind: 'capacity', key: 'talentTrees', amount: 1 }]`, and the exact description from Seams.
  - Export `ownsTalentTrees(profile: Pick<Profile, 'upgrades'>): boolean` (`capacity(profile, 'talentTrees', 0) > 0`).
  - Note: Adding Training Grounds expands Guild Hall Tier I from 9 to 10 slots (*The Long Muster* stays at `Math.floor(5)` — 5 of 10 bought reaches the 50% threshold); update Guild Hall / town tests and record the `--pacing` delta in the build PR.

### 3. Pure talent build engine (`src/meta/talents.ts`)

- `TalentBuild = TalentRanks` (`Readonly<Record<string, number>>`): canonical sparse map storing only positive integer ranks (`1..maxRank`), omitting `0`-rank nodes.
- Pure helpers:
  - `talentBudget(profile, classId)`: returns `masteryOf(profile, classId).points` (0..40).
  - `pointsSpent(build)`: sum of ranks across all nodes in `build`.
  - `pointsInTree(build, treeId)`: sum of ranks for nodes belonging to `treeId`.
  - `pointsBelowRow(build, treeId, row)`: strict sum of ranks for nodes in `treeId` with `node.row < row` (row gate `TALENT_ROW_GATES[row - 1]` must be met strictly by shallower rows so spending in row `r` cannot bootstrap row `r` itself).
  - `talentRank(build, talentId)`: current rank (`0` if absent).
  - `talentStatus(build, talentId, budget)`: `'maxed' | 'ranked' | 'available' | 'excluded' | 'locked'`.
  - `canSpendPoint(classId, build, talentId, budget)` & `spendPoint(classId, build, talentId, budget)`: checks class ownership (`TALENTS.get(id)` belongs to a tree of `classId`), remaining budget (`pointsSpent < budget`), `rank < maxRank`, row gate (`pointsBelowRow >= TALENT_ROW_GATES[row - 1]`), all `requires` at rank >= 1, and no other node in `exclusiveGroup` already spent; returns `{ ok: true } | { ok: false; reason }` or updated canonical `TalentBuild`.
  - `canRemovePoint(classId, build, talentId)` & `removePoint(classId, build, talentId)`: checks rank > 0, no node in the same tree with rank > 0 depends on `talentId` via `requires` (when rank would become 0), and no node at any deeper row `r > node.row` would drop below `TALENT_ROW_GATES[r - 1]`; returns blocking reason or decremented `TalentBuild`.
  - `resetTalentTree(build, treeId)` & `resetTalents()`: pure full-tree / full-build reset (clearing a whole tree cannot leave dangling deeper-row or same-tree prerequisite violations).
  - `defaultTalentBuild(classId, budget)`: builds a valid `TalentBuild` of `Math.min(budget, order.length)` points from `TALENT_DEFAULTS`.
  - `talentBuildProblems(classId, build, budget?)` & `playableTalents(profile, classId, build, options?)`: validates/filters stored or imported builds (dropping unknown ids, wrong-class nodes, exclusive clashes, broken row gates / requires, or points above budget, in deterministic order).

### 4. Persistence, migration, Prepare choices & Loadouts

- **Adventurers slice (`src/meta/slices/adventurers.ts`, `src/meta/adventurers.ts`):**
  - Add `readonly talents?: TalentRanks` to `AdventurerRecord`.
  - Bump `adventurersSlice` `version: 2` → `version: 3` with migration `3: (old) => old` (existing v2 records carry no `talents` field and default cleanly).
  - Extend `recordSchema` with optional `talents: z.record(z.string().regex(/^talent\.[a-z][a-z0-9_]*$/).max(80), z.number().int().positive())`, enforcing in `superRefine` that keys are valid `TalentId` format and non-empty if present, and adding a `decodeSave`/`checkProfile` v2 → v3 migration round-trip test.
  - Add `setRecordTalents(slice, id, build | null)` in `src/meta/adventurers.ts` (validating via `talentBuildProblems(record.classId, build)`).
- **Prepare choices & party fill (`src/meta/prepare/party.ts`, `src/ui/prepare/components/PartyPanel.tsx`):**
  - Add `readonly talents?: TalentRanks` to `RecruitPick` and `pickSchema` (`.optional().catch(undefined)`).
  - Add `withoutBuild` / extend `withoutTactics(pick)` in `PartyPanel.tsx` so switching a slot's class clears both `tactics` and `talents`.
  - In `fillParty` (`src/meta/prepare/party.ts`) and `startRun` (`src/meta/prepare/build.ts`):
    - Compute class `level = masteryOf(profile, classId).level`, `budget = masteryPoints(level)`, and `overflow = masteryOverflowLevels(level)`.
    - When `ownsTalentTrees(profile)` is true:
      - Chosen-class Prepare slot: use `pick.talents` if present (validated/clamped via `playableTalents`), else `record.talents` for returning records, else `defaultTalentBuild(classId, budget)` when `budget > 0` (see Open Question 3).
      - Random recruit slot: always `defaultTalentBuild(classId, budget)`.
      - Omit `talents` from `AdventurerConfig` when empty (`{}`).
    - When `overflow > 0` (see Open Question 4 for whether Training Grounds gates overflow too): set `masteryOverflow: overflow` on `AdventurerConfig`.
- **Saved builds & loadouts (`src/meta/loadouts.ts`, `src/ui/tactics/BuildBar.tsx`, `src/ui/tactics/TacticsPanel.tsx`, `src/ui/prepare/components/TacticsPanel.tsx`):**
  - Add `readonly talents?: TalentRanks` and `readonly classId?: string` support cleanly in `applyAdventurerBuild` and `applyPartyLoadout`:
    - `ApplyBuildOptions` gains `readonly classId?: string`, `readonly allowTalents?: boolean` (default `true`, set `false` mid-run).
    - `ApplyPartyLoadoutOptions` gains `readonly slotClasses?: readonly (string | undefined)[]`, `readonly allowTalents?: boolean`.
    - `SkipReason` adds `'wrongClass' | 'overBudget' | 'inRun'` (`SkippedOption.axis` adds `'talent'`), formatted cleanly in `formatSkippedOptions`.
    - During a run (`allowTalents: false`), applying a build or party loadout applies tactics as today and reports any non-empty `talents` in `skipped` with reason `'inRun'` (`"Talents cannot be changed during a run"`). Between runs on Prepare, matching-class builds apply both tactics and valid talents up to current `talentBudget(profile, classId)`.
  - Replace all three `talents: {}` placeholders:
    1. `src/ui/tactics/BuildBar.tsx`: add `talents?: TalentRanks` to `captureCurrent()`, pass `current.talents ?? {}` to `saveAdventurerBuild`, update tooltip copy (`role, range, focus, habits and talents`).
    2. `src/ui/prepare/components/TacticsPanel.tsx`: pass slot `talents` in both `PartyLoadoutBar.captureCurrent` and `BuildBar.captureCurrent`; on apply, merge `applied.talents` alongside `applied.picks` onto the Prepare `RecruitPick`.
    3. `src/ui/tactics/TacticsPanel.tsx`: read `m.talents` from the sim snapshot so `PartyLoadoutBar` and `BuildBar` capture the member's active talent build when saving a build mid-run, and pass `{ habitSlots: slots, classId: m.classId, allowTalents: false }` when applying builds/loadouts mid-run.

### 5. Sim state, stats, abilities seam & invariants

- **`src/sim/state.ts`:**
  - Bump `STATE_VERSION` from `43` to `44` (or `main + 1` at build time), updating the `State version` list in `docs/ARCHITECTURE.md`.
  - Add optional `talents?: Record<string, number>` and `masteryOverflow?: number` to `AdventurerConfig` and `AdventurerPart`. Absent when `{}` / `0`, keeping no-talent runs hash-neutral prior to the version bump.
- **`src/sim/createRun.ts`:**
  - Validate `member.talents` (`talentBuildProblems(member.classId, member.talents)` without assuming profile cap so fixed/test configs up to 40 points work identically, rejecting unknown/wrong-class/broken-gate builds) and copy onto `entity.adventurer.talents` when non-empty.
  - Validate and copy positive integer `member.masteryOverflow` onto `entity.adventurer.masteryOverflow`.
  - Extend `startingAbilities(member)` cleanly alongside `ClassDef.abilities` and `member.abilities`: collect every `{ kind: 'ability', ability }` grant from spent nodes in `member.talents`, deduplicating preserving order.
- **`src/sim/stats/talents.ts` (registered in `STATS_DOMAIN`):**
  - `SOURCE_TALENTS` (`BundleSource`, `'stats.talents'`):
    - Visits each adventurer's own `adventurer.talents`: for every node with `scope !== 'party'` `bundle` grants, calls `visit(grant.bundle, node.id, 1)` **once per rank** (just like `upgradePartyBundles` + `SOURCE_ATTACHED`), so `groupStatParts` (`src/sim/stats/groupParts.ts`) collapses multi-rank passives into `"Thick Hide ×5"` automatically!
    - Also visits party-scope talent bundles across `state.party`: for every living/present party member whose `talents` contains a `scope: 'party'` `bundle` grant (e.g. *Long Campaign*), calls `visit(grant.bundle, node.id, 1)` once per rank. Note: additive across party members carrying the same node, credited to the talent def id.
  - `PROVIDER_MASTERY_OVERFLOW` (`StatProvider`, `'stats.mastery_overflow'`):
    - If `stat === 'hp'` and `(entity.adventurer?.masteryOverflow ?? 0) > 0`, calls `sink('add', overflow * MASTERY_OVERFLOW_HP, a.classId, \`${CLASSES.get(a.classId).name} Mastery (+${overflow})\`)`.
- **`src/sim/abilities/state.ts` (strictly respecting ETH-088 / ETH-037 boundary):**
  - Extend `resolveAbility(state, caster, def)` — without touching `src/sim/ai/abilities.ts`, `src/content/abilities.ts`, or statuses — to apply `abilityMod` grants from `caster.adventurer?.talents` whose `abilities` includes `def.id`:
    - Adjust `range` (only when numeric or after `'weapon'` resolution, min 0), `radius` (min 0, adding flat `radiusAdd * rank` and optional `radiusByRank[rank - 1]`), `mp` (min 0), and `cooldown` (`Math.max(1, Math.round((def.cooldown + cooldownAdd * rank) * (1 + (cooldownPct ?? 0) * rank / 100)))`).
    - See Open Question 2 regarding effect/strike modifiers (`ResolvedAbility` vs deferred).
- **`src/sim/snapshot.ts`:**
  - Add `readonly talents: Record<string, number>` (default `{}` when absent, plain clone when present) to `PartyMemberView` so tooltips, inspect panels, and `TacticsPanel` loadout capture can read active builds deterministically.
- **`registerInvariant('stats.talents', ...)`:**
  - Checks that `adventurer.talents` keys are valid `TALENTS`, belong to `adventurer.classId`, have integer ranks `1..maxRank`, satisfy row gates (`pointsBelowRow >= TALENT_ROW_GATES[row - 1]`), `requires`, and `exclusiveGroup` uniqueness, and total spent points `<= MASTERY_TALENT_CAP` (40); and that `masteryOverflow` (when defined) is a positive safe integer.

### 6. Shared tree graph component & UI (`src/ui/`)

- **Split presentational graph (`src/ui/kit/NodeTree.tsx` & `NodeTree.module.css`):**
  - Extract pure graph rendering out of `src/ui/town/UpgradeTree.tsx`: configurable `rows`, `columns`, `rowLabels` (I..V), `edges` (`fromId -> toId`, open vs locked state), `orMarks` between pick-one pairs, `dividers` (used for building tier gates in Town and point-threshold row gates `Needs 4 pts` in Talents), and node cells rendered via typed view-model props (`id, name, row, column, status, rank?, maxRank?, badge?, subline?, tooltip, selected, onSelect`).
  - Rewire `src/ui/town/UpgradeTree.tsx` onto `<NodeTree />`, preserving every DOM/ARIA attribute, CSS variable, class hook, and interaction so existing `test/ui/town.test.tsx` passes identically.
- **Talent editor panel (`src/ui/prepare/components/TalentsPanel.tsx` & `src/ui/prepare/panels/talents.ts`):**
  - `definePreparePanel({ id: 'talents', title: 'Talents', column: 'loadout', order: 10, Component: TalentsPanel, shown: ownsTalentTrees })`.
  - Features:
    - Party slot tabs/selector (`Slot 1 · Vanguard`, etc.); Random slots show a clear hint that random recruits use the class default build.
    - Class Mastery summary bar: `Points spent X / budget (Mastery N)` + overflow bonus note (`+K max HP from Mastery > 40`) + `Reset build` button.
    - Tree selector tabs for the class's 3 trees showing per-tree points spent (`Bulwark (21) · Warlord (0) · Breaker (19)`).
    - `<NodeTree />` for the selected tree with row labels & row-gate dividers (`0 / 4 / 8 / 13 / 20 points`), node kind badges (`Ability`, `Upgrade`, `Passive`, `Capstone`), rank `r/max`, pick-one `"or"`, SVG prerequisite lines, and accessible tooltips/descriptions.
    - Selected `NodeDetail` card: current rank & effect, next rank preview, requirements, blocking reason (`"Spend 2 more points in Bulwark above row 3"`), `Spend point` (`+1`), `Remove point` (`-1`), `Reset tree`, and `Reset all`.
    - Live lock outside Prepare: rebuilding is free between runs on Prepare, and impossible during a run (no in-run editor exists, and loadout apply refuses talent edits while `runActive`).
- **Mastery & Prepare preview text:**
  - Update `src/ui/shell/masteryText.ts` (`MASTERY_HELP`) and `src/ui/town/MasteryList.tsx` tooltip (`"Talent points banked"` → explain 40-point cap, Training Grounds unlock in Guild Hall, and `+1 max HP` per level past 40).
  - Update `src/ui/prepare/components/attributePreview.ts` / `PartyPanel.tsx` so slot previews show spent talent points summary and overflow HP bonus when active.

### 7. Codex, tooltips, reachability & §11.6 guards

- **Codex (`src/ui/codex/renderers/talent.tsx`):**
  - Add renderer for `TALENTS` (`order: 67`, `alwaysKnown: true` like `Tactics`? No — acceptance criteria says *"Every node has Codex and tooltip text"*, so keep `alwaysKnown: true` and visible in Codex grouped by `<Class> · <Tree>`, or check whether hidden vs visible Codex tab is better; keep visible & `alwaysKnown: true` so every talent def is inspectable in Codex and `Explain` tooltips).
  - Fields: `Tree` (Class · Tree name), `Kind` (`Ability` / `Upgrade` / `Passive` / `Capstone`), `Row gate` (`Needs N points in <Tree>`), `Ranks` (`1` or `1..N`), `Pick one` (when in `exclusiveGroup`), `Requires`, `Granted ability` (`Explain` link for `ability` nodes), and `Effect` (formatted from `grants` + `abilityMod`).
- **Reachability (`tools/content-reachability.ts`):**
  - Extend `// Abilities (ETH-037)` to collect ability grants from `TALENTS` (as well as `CLASSES`), matching the comment Claude left in PR #161 (`Talent grants join the sources with ETH-088`).
- **Contract & Property Guards (§11.6):**
  - `test/ui/codex.test.tsx`: `TALENTS` passes all non-empty description/hint/render checks (and `Reachability` checks talent-granted abilities).
  - `test/sim/soak.test.ts`: `stats.talents` invariant runs on every step of every soak seed.
  - `test/meta/`: v2 → v3 save migration test for `adventurersSlice` + `loadouts` round-trip with non-empty `talents`.
  - `test/ui/town.test.tsx`: full regression check after extracting `<NodeTree />` and adding `UPGRADE_TRAINING_GROUNDS`.

### 8. Harness `--talents` flag in all 5 places

- **CLI flag syntax:** `--talents SPEC[;SPEC...]`
  - `SPEC` forms:
    - `none` — 0 points spent (overrides any profile Training Grounds / default builds)
    - `default` — class default build up to 40 points (`defaultTalentBuild(classId, 40)`)
    - `default:N` — class default build at Mastery level `N` (clamped at 40 talent points; when `N > 40`, also sets `masteryOverflow = N - 40`)
    - `id[:rank],id[:rank],...` — explicit build (`talent.` prefix optional; `:rank` defaults to 1), validated against that member's class via `talentBuildProblems`
  - Single `SPEC` applies to every party member; semicolon-separated specs (`vanguard_a;outrider_b`) apply per party slot (length must match party size when > 1).
- **The 5 harness places:**
  1. `tools/headless/tacticsArgs.ts`: `parseTalents(raw)` parser (syntax + known talent id checks; class/tree rule validation happens per member once classes are resolved).
  2. `tools/headless/args.ts` + `tools/headless/runOptions.ts` + `tools/headless/config.ts`: add `talents: TalentSpec[] | null` (or parsed string specs) to `SimArgs`, `RunArgs`, `HeadlessOptions`, `USAGE` help text, and `completeRunArgs`.
  3. `tools/headless/talents.ts` + `setupTalents(party, options, profile)`: layered cleanly after `setupTactics`, populating `AdventurerConfig.talents` and `masteryOverflow` per member (and validating with `talentBuildProblems` per member, naming the member on error).
  4. `tools/compareFlags.ts`: emit `['--talents', ...]` in `tacticsFlags` / `tacticsReportArgs` so `--compare` forwards `--talents` and stops cleanly if the base ref lacks `--talents`.
  5. `tools/headless/tacticsSweep.ts`: allow or guard cleanly per Open Question 6.

### 9. Sample content scope (Vanguard draft from `docs/design/m4-classes.html`)

- Per Seams, ETH-088 owns the engine, UI, Training Grounds, and harness flag; ETH-200 owns the finalized Vanguard trees (along with any new mechanics like Banner ground zones in ETH-209).
- To keep ETH-088 focused, ship **minimal engine-exercising Vanguard sample trees** (using only existing ETH-037 / ETH-199 / ETH-088 primitives — passive bundles, ability grants, cooldown/radius/mp `abilityMod` upgrades, and row gates 0/4/8/13/20 + row 3 pick-ones + a row 5 capstone + a 40-point default build) OR keep sample trees purely in tests? **See Open Question 1** — recommended: ship the engine-native subset of the `docs/design/m4-classes.html` Vanguard draft (with clean TODO/handoff notes for ETH-200 / ETH-209) so Training Grounds immediately opens real playable trees in town/Prepare, Codex, and `--talents default:40` smoke runs without modifying `src/sim/ai/abilities.ts`.

### 10. Files & sizes (§10.1 watch target: < 400 lines per new file)

| File | Change | Est. lines |
|---|---|---|
| `src/content/talents.ts` | New: `TALENT_TREES`, `TALENTS`, `TALENT_DEFAULTS`, Zod + tree checks | ~260 |
| `src/content/vanguardSampleTalents.ts` | New (if Q1 = ship sample): Vanguard sample trees & abilities | ~220 |
| `src/content/town/guildHall.ts`, `src/content/upgrades.ts`, `src/content/registries.ts`, `src/content/index.ts` | Add `UPGRADE_TRAINING_GROUNDS`, `CAPACITY_INFO.talentTrees`, register kinds | +35 |
| `src/meta/talents.ts` | New: pure build rules, row gates, spend/remove/reset, `playableTalents` | ~240 |
| `src/meta/mastery.ts` | Cap `masteryPoints` at 40, overflow helpers, `overflowHp` on `MasteryView` | +25 |
| `src/meta/slices/adventurers.ts`, `src/meta/adventurers.ts` | `talents` on `AdventurerRecord`, slice v2→v3 + migration, `setRecordTalents` | +45 |
| `src/meta/prepare/party.ts`, `src/meta/prepare/build.ts`, `src/meta/loadouts.ts` | `RecruitPick.talents`, `startRun` wiring, loadout `talents` apply/skip | +85 |
| `src/sim/state.ts`, `src/sim/createRun.ts`, `src/sim/snapshot.ts` | `talents`/`masteryOverflow` fields, `STATE_VERSION` 43→44, `startingAbilities` | +40 |
| `src/sim/stats/talents.ts`, `src/sim/stats/index.ts`, `src/sim/abilities/state.ts` | `SOURCE_TALENTS`, `PROVIDER_MASTERY_OVERFLOW`, `stats.talents` invariant, `resolveAbility` mods | ~180 |
| `src/ui/kit/NodeTree.tsx` & `.module.css`, `src/ui/town/UpgradeTree.tsx` | Shared `<NodeTree />` extracted cleanly | ~260 / ~190 |
| `src/ui/prepare/components/TalentsPanel.tsx` & `panels/talents.ts` & CSS | New Prepare panel (`ownsTalentTrees`) | ~300 |
| `src/ui/prepare/components/PartyPanel.tsx`, `TacticsPanel.tsx`, `src/ui/tactics/BuildBar.tsx`, `src/ui/tactics/TacticsPanel.tsx`, `attributePreview.ts` | Clear talents on class change; replace all 3 `talents: {}`; preview note | +60 |
| `src/ui/codex/renderers/talent.tsx`, `src/ui/town/MasteryList.tsx`, `src/ui/shell/masteryText.ts` | Codex renderer, cap/overflow help text | ~110 |
| `tools/headless/tacticsArgs.ts`, `talents.ts`, `args.ts`, `runOptions.ts`, `config.ts`, `tools/compareFlags.ts`, `tools/headless/tacticsSweep.ts`, `tools/content-reachability.ts` | `--talents` in 5 places + ability reachability via talent grants | ~190 |
| `docs/ARCHITECTURE.md` | Document talent system, `STATE_VERSION` 44, §6.1 `adventurers` v3 | +40 |
| Tests (`test/content/talents.test.ts`, `test/meta/talents.test.ts`, `test/sim/talents.test.ts`, `test/ui/talents.test.tsx`, headless + migration + loadout updates) | Full unit, UI, invariant, migration, and harness coverage | ~700 |

### 11. Order of building & verification

Each step is its own small commit keeping `npm run check` green:
1. Content kinds (`TALENT_TREES`, `TALENTS`, `TALENT_DEFAULTS`, validation, Codex renderer stub, `content-reachability.ts`), `UPGRADE_TRAINING_GROUNDS`, and `CAPACITY_INFO.talentTrees`.
2. Meta layer: `mastery.ts` 40-point cap + overflow, `src/meta/talents.ts` build rules, `adventurers` v2 → v3 migration, `prepare` + `loadouts` wiring and tests.
3. Sim layer: `AdventurerConfig`/`AdventurerPart` fields, `createRun`, `src/sim/stats/talents.ts` (`SOURCE_TALENTS`, `PROVIDER_MASTERY_OVERFLOW`, `stats.talents` invariant), `resolveAbility` `abilityMod`, snapshot `talents`, tests.
4. UI layer: extract `<NodeTree />` + refactor `UpgradeTree.tsx` (`town.test.tsx` green), build `TalentsPanel`, replace the 3 `talents: {}` loadout sites, update `MasteryList`/`MASTERY_HELP`/Codex/preview, UI tests.
5. Headless `--talents` across all 5 places + tests + sample content (per Q1) + `docs/ARCHITECTURE.md`.
6. **Pre-bump T0 & smoke checks** (before `STATE_VERSION` 43 → 44 commit so `stateHash` compares identically against `main`):
   - `npm run sim -- --seeds 20 --compare origin/main --jobs 3` (fresh profile, Training Grounds unowned, 0 Mastery → 20/20 identical state hashes).
   - `npm run sim -- --seeds 20 --upgrades upgrade.training_grounds --classes vanguard --talents default:40 --jobs 3` (and `default:50`) smoke check + `--pacing` Guild Hall table (confirming Tier I +1,500 Renown shift).
7. Final `STATE_VERSION` 43 → 44 commit, `npm run check`, and `npm run dev` manual UI sanity check (Guild Hall Training Grounds + Prepare Talents tree interactions + Save/Apply Loadout + zero console errors).

### 12. Open questions for Nate

1. **Sample Vanguard content in ETH-088:** Should ETH-088 ship a working **engine-native subset** of `docs/design/m4-classes.html`'s Vanguard trees (using existing ETH-037/ETH-199 primitives so Training Grounds opens real playable trees in the UI, Prepare loadouts, Codex, and `--talents default:40`, with ETH-200 swapping in/completing the remaining bespoke effects like Banner ground zones from ETH-209), or should ETH-088 ship **zero production talent nodes** (test-only fixtures only) until ETH-200?
   *Recommend:* Ship the Vanguard sample trees with engine-native abilities/upgrades/passives, plus a clear handoff note for ETH-200. (Note: if Vanguard carries 3 empty trees until ETH-200, Training Grounds opens an empty screen in the app until then.)
2. **Scope of `abilityMod` in `resolveAbility` now:** `ResolvedAbility` (`src/sim/abilities/state.ts`) currently returns `{ range, radius, cooldown, mp }`. Should ETH-088 extend `ResolvedAbility` with flat/percent modifiers for `strike` accuracy/damage and `effect` amount/turns/potency (needed by upgrades like *Bastion*, *Second Breath*, *Quartermaster*, *Ruin*) now, or keep `abilityMod` limited to `{ range, radius, cooldown, mp }` here and let ETH-200 add effect/strike overrides?
   *Recommend:* Include effect/strike modifiers in `ResolvedAbility` cleanly now so `upgrade` nodes work out of the box and ETH-200 stays pure content (`type: content`).
3. **Untouched chosen-class Prepare slots:** When Training Grounds is owned and a Vanguard slot has Mastery > 0, what should an **untouched** Prepare slot do on `Descend`?
   - **A (recommended):** Fill from `defaultTalentBuild(classId, budget)` just like untouched tactics default to `classTactics` (`"A random recruit or untouched slot plays their class's default build"`), until the player customizes or clicks Reset.
   - **B:** Start with 0 points spent unless the player allocates points (while only Random recruits get the default build).
4. **Mastery overflow (`+1 max HP` past level 40) gate:** Does `+1 max HP per level past 40` apply automatically to every adventurer of that class once Mastery exceeds 40, or only once `upgrade.training_grounds` is owned?
   *Recommend:* Apply automatically once Mastery exceeds 40 (the Seams section specifically says *"the talent screen opens once `upgrade.training_grounds` is owned"* and *"Mastery XP banks before then"*; also keeps headless `--talents default:50` testing clean without needing `--upgrades upgrade.training_grounds`).
5. **Talent UI placement on Prepare:** On `PrepareScreen` (3 columns: Party, Loadout & tactics, Where & how hard), should `TalentsPanel` be an **inline tabbed panel** inside the `Loadout & tactics` column above `TacticsPanel` (slot selector + 3-tree tab toggle drawing one tree at a time via `<NodeTree />`, keeping the column compact), OR a **full-width modal/drawer** opened from each party slot showing all 3 trees side-by-side?
   *Recommend:* Inline tabbed panel (`column: 'loadout', order: 10`), matching `PreparePanelDef` and reusing the same column width `<NodeTree />` was designed for in Town.
6. **`--tactics-sweep` interaction (`tools/headless/tacticsSweep.ts`):** Should `--tactics-sweep` **allow `--talents ...`** (so ETH-146 can sweep all tactics against a talented party, e.g. `npm run sim -- --tactics-sweep --classes vanguard,outrider --talents default:40`), or reject `--talents` inside `sweepConflicts` alongside `--tactics`/`--loadout`?
   *Recommend:* Allow `--talents` with `--tactics-sweep` (only conflicting if `--tactics-sweep` ever sweeps talent builds itself), since tactics and talents are orthogonal axes.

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
- 2026-12-04: ETH-037 merged (`b5266f8`); drafted the ETH-088 implementation spec (`## Spec (draft for Nate)`) on branch `eth-088-talent-engine` for Nate's spec gate review. No code yet.
- 2026-12-04: Nate approved the spec and all 6 defaults. Status in-progress.
- 2026-12-04: Implemented talent content/engine/UI/headless `--talents` across `src/content/`, `src/meta/`, `src/sim/`, `src/ui/`, and `tools/`. Pre-bump T0 `--compare origin/main` passed 20/20 identical state hashes; `--talents default:40` and `default:50` ran 20 seeds at 95.0% win, 0 deaths, 8.25 stuns/run with 0 invariant errors; `--pacing` shows *Training Grounds* (1,500 Renown, 3.7 runs alone, Guild Hall Tier I band 29.3 runs). Bumped `STATE_VERSION` 43 -> 44 and marked `pending-review`.
- 2026-12-04: Reviewed by Claude: `npm run check` green (2095 tests); T0 against `origin/main` gives every metric identical over 20 seeds (all hashes differ only from `STATE_VERSION` 44). Sample Vanguard trees are stand-ins: ETH-200 replaces them with the design page's trees and retargets upgrades such as Concussive Bash at ETH-205's Shield Bash. Merged on Nate's go-ahead. Done.
