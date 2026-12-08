---
id: ETH-173
title: Resurrection - the capstone of the Lorekeeper's healing tree
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-160, ETH-203]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-07
---

## Summary
A costly resurrection ability that brings a fallen party member back during the run. It is the capstone of the Lorekeeper's healing tree (Nate, 2026-12-04), not a class of its own. It needs a rare reagent, bought in town (so the party comes prepared) or found in the dungeon.

## Why
Nate's idea (2026-11-24). Death is permanent, so a way to undo one, at a real price, is a strong reason to build a Lorekeeper for it and to prepare for it. As the healing tree's capstone, it makes the Lorekeeper the guild's best healer.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate)
- [x] Only during the run: once the run ends, the dead stay dead (assumed; confirm in the spec)
- [x] The reagent is sold in town and appears rarely in the dungeon
- [x] **Call Back** as drawn and approved on the design page (Nate, 2026-12-05): revives a fallen ally on the same floor at a third of their HP, for 12 MP and one reagent, at most **once a floor**. Use-when: an ally has fallen on this floor and no foe is within 3. This item sets the reagent and its price
- [x] The resurrected member comes back weakened; the AI and rules can trigger it
- [x] Codex, tooltip and log text

## Notes
- **Owner: Gemini** (Nate, 2026-12-05), its third M4 item after ETH-209 and ETH-200. Gemini writes the spec for Nate, then builds. ETH-203 (Lorekeeper trees, Claude) must be merged first: it holds the capstone slot.

## Seams
- Death handling in `src/sim/combat/*` and dead-ally targeting in `src/sim/abilities/{targets,cast,candidates}.ts`: a fallen ally becomes a valid target only for revival effects. Every other target filter must still skip the dead.
- A per-floor "used" flag and any revival state are run state: register invariants and bump `STATE_VERSION`.
- The reagent goes in `src/content/items.ts`, with town shop content and rare dungeon loot. ETH-143's reachability check must see it.

## Spec
Plain summary: unlocks the Lorekeeper's Mending capstone (`talent.lorekeeper_call_back`, bringing Mending to 25 spendable points and 75 across the Lorekeeper's three trees), adds `ability.call_back`, a new `'reagent'` item category with **Calling Salt** (`item.calling_salt`), a dedicated revival weakness status **Frail** (`status.frail`, since `status.shaken` was taken by ETH-202), a Guild Hall **Supplies** pantry (`supplies` profile slice + Prepare packing stepper), rare dungeon drops, and the `fallenAlly` / `revive` / cast `oncePerFloor` + `reagent` engine support. Numbers are first drafts; ETH-146 tunes them.

### Files and IDs
- **Content:**
  - `src/content/itemTypes.ts`: add `'reagent'` to `ITEM_CATEGORIES` and `ITEM_CATEGORY_INFO` (`{ label: 'Reagents', verb: 'uses' }`).
  - `src/content/reagentItems.ts` (re-exported from `src/content/items.ts`): `ITEM_CALLING_SALT` (`id: 'item.calling_salt'`, category `'reagent'`, weight `1`, stack `5`, value `100`, `loot: { weight: 0.6, minDepth: 3 }`) and `TOWN_SUPPLIES`.
  - `src/content/lorekeeperStatuses.ts`: `STATUS_FRAIL` (`id: 'status.frail'`, harmful, `stacking: 'refresh'`, 20 turns, `clearOnFloorChange: true`: `−2` damage, `−2` accuracy, `−1` armor).
  - `src/content/lorekeeperAbilities.ts`: `ABILITY_CALL_BACK` (`id: 'ability.call_back'`, `tags: ['heal']`, `target: 'fallenAlly'`, `range: 1`, `oncePerFloor: true`, `cooldown: 1`, `mp: 12`, `reagent: 'item.calling_salt'`, effect `{ kind: 'revive', hpShare: 1 / 3, status: 'status.frail', turns: 20, to: 'other' }`, `useWhen: [[{ kind: 'foesNear', within: 3, atMost: 0 }]]`).
  - `src/content/lorekeeperMending.ts`: unlock `TALENT_LOREKEEPER_CALL_BACK` (remove `locked`, set `grants: [{ kind: 'ability', ability: ABILITY_CALL_BACK.id }]`, update description).
  - `src/content/abilities.ts`: add `'fallenAlly'` to `ABILITY_TARGETS`, allow `oncePerFloor: true` on cast abilities, add optional `reagent?: string` item id + ref check in `ABILITY_KIND`, and update `abilityProblems`.
  - `src/content/bundles.ts`: add `revive` (`{ kind: 'revive', hpShare, status?, turns?, to? }`) to `Effect` union, schema, and `effectRefs`.
- **Sim:**
  - `src/sim/abilities/{targets,cast,candidates,state,reagent,ai}.ts`: isolate `'fallenAlly'` targeting in `targets.ts` (`range: 1`, fallen party members on the same floor) so every existing `ally`/`living` filter keeps skipping the dead; support `oncePerFloor: true` in `castBlocker` and `runCast` via `usedOnThisFloor` / `markFloorUse`; look up and consume `def.reagent` across the caster's pack first, then any living party member's pack on the same floor; rank `revive` in `powerOf` above normal heals; add `cond.can_revive_ally -> act.seek_fallen_ally` above `cond.heading_out` in `BASELINE_RULES` (with stance/habit/scout rules yielding).
  - `src/sim/abilities/reviveEffects.ts` (registered in `src/sim/combat/index.ts`): `EFFECT_REVIVE` handler sets HP to `Math.max(1, Math.floor(maxHp / 3))`, keeps remaining MP (clamped to max), resets energy to `0`, clears pre-death statuses, applies `status.frail` (20 turns, `clearOnFloorChange: true`, bypassing `statusResist` as a revival cost), places the ally on their death tile or the nearest open non-blocking tile within 3 steps of it (else within 3 of the caster; the cast fails when no tile is free), removes their id from `state.domains.run.fallen`, and emits `revived`.
  - `src/sim/run/{index,end,trackers}.ts`: add `revived` and `suppliesSettled` events and `adventurerRevived` chronicle kind; `DEATHS_TRACKER` removes the earlier `fell` entry on `revived` so revived survivors return `active` in the roster while a second fall records their final death.
  - `src/sim/combat/tacticRoles.ts`: let `act.tend_ally` also pick `Call Back` when an ally has fallen on this floor.
  - `src/sim/items/{reagentDrop,sale,inventory,kit}.ts`: spawn dungeon `reagent` drops (`REAGENT_PLAN_HOOK`) only when at least one party member knows a reagent-using ability (keeping T0 gameplay unchanged); mark town-brought supplies (`kit: true`) so unused ones return to town stock on victory/retreat instead of selling for Trophies; sell dungeon-found reagent overflow above `RunConfig.supplyRoom` in `itemSale` (`itemsSettled`); settle unused/found supplies via `settleSupplies` (`extras['run.supplies']`, `suppliesSettled` event); protect reagents from auto-drop when a party member knows a reagent ability.
  - `src/sim/state.ts`: bump `STATE_VERSION` from `48` to `49` (`RunConfig.townSupplies`, `RunConfig.supplyRoom`, `adventurerRevived` chronicle kind).
- **Meta and UI:**
  - `src/meta/slices/{supplies,history}.ts`: `supplies` profile slice (`stock: Record<string, number>`, cap `10`; unknown ids kept and ignored, counts over `maxStock` clamped on read) auto-initialized on older saves without bumping `SAVE_VERSION`; `history` slice bumped to v8 (`RunRecord.supplies`); `onRunResult` returns unused town-bought supplies and banks dungeon-found reagents up to cap (excess sold for Trophies in `itemSale`).
  - `src/meta/supplies.ts`: pure buy helper (**150 Trophies** per Calling Salt) and shop-gate availability helper.
  - `src/meta/prepare/supplies.ts`, `src/meta/prepare/index.ts`, `src/meta/prepare/build.ts`: pack `0–3` reagents from town stock (default `1` when stock > 0 and a Lorekeeper in the party has Call Back), pass `supplyRoom`, and deduct packed reagents on `startRun`. (Built as `0–3`; cut to `0–1` on Nate's word 2026-12-07.)
  - `src/ui/town/{GuildHallPanel,SuppliesList}.tsx`: **Supplies** buy section beside `MasteryList`, gated on the Guild Hall shop gate.
  - `src/ui/prepare/components/SuppliesPanel.tsx` & `src/ui/prepare/panels/supplies.ts`: packing stepper on Prepare.
  - `src/ui/codex/`: Reagents item category, ability `reagent`/`fallenAlly`/`oncePerFloor` facts, and `revive` effect text.
  - `src/ui/shell/logText/` & Run Summary: `revived` and `suppliesSettled` log lines, `adventurerRevived` chronicle text, and Run Summary supplies settlement line.
  - `docs/design/m4-classes.html`: update the Call Back placeholder note once built.

### Guards, tests, T0 and smoke
- **Guards (§11.6):** `EFFECT_POTENCY_CASES` in `test/sim/stats.test.ts` gets `revive` (`0.5x` / `1x` / `1.5x`); Codex discoverability (`test/ui/codex.test.tsx`); ETH-143 reachability (`test/content/reachability.test.ts`).
- **Content tests:** `test/content/lorekeeperTrees.test.ts` updated (`24` → `25` Mending points, capstone check, remove placeholder-locked assertions).
- **Sim & meta tests (fixed seeds, hand-built maps):** Call Back use-when (`foesNear(3, atMost: 0)` pass/fail, no fallen ally, fallen ally on another floor, `< 12` MP, missing reagent, already used on this floor), reagent consumption from caster vs same-floor ally, placement on blocked death tile, status clearing + Frail applied, double-death vs revive-and-survive `DEATHS_TRACKER` & `adventurers` record status, Healer/Warden/Hexer & baseline AI triggering, and town supply buy/pack/return/wipe-loss.
- **T0 & smoke:** `npm run sim -- --seeds 20 --compare origin/main` (0 hash diffs with Call Back unowned / no reagents packed), plus a 20-seed smoke run with a Lorekeeper party carrying Call Back + reagents, `npm run check`, `npm run validate:content`, `npm run build`, and `npm run dev` UI check.

### Open questions for Nate
1. **Run-only resurrection (confirming AC):**
   - **Recommend:** Call Back only works during the run on an ally fallen on the same floor. Anyone still fallen when the run ends (victory, retreat, or wipe) stays permanently dead in the roster/graveyard; anyone revived who survives to exit returns `active`.
2. **Reagent name, town shop, currency & price:**
   - **Recommend:** Add **Calling Salt** (`item.calling_salt`, new `'reagent'` category, always identified on sight, weight 1, stack 5, value 100). Add a **Supplies** buy section to the **Guild Hall** panel (beside Class Mastery) backed by a `supplies` profile slice (cap 10), priced at **150 Trophies** each. On Prepare, pack `0–3` from stock (default `1` when stock > 0 and a Lorekeeper has Call Back). Unused town-bought reagents return to town stock on victory/retreat (not sold for Trophies) and are lost on a wipe or if the carrier ends the run fallen.
   - *Alternatives:* Price in **Renown** (e.g. 200 Renown) instead of Trophies; or skip a persistent stockpile and use a simpler non-refundable per-run fee on Prepare ("Pack N reagents — 150 Trophies each", spent on Descend).
3. **Dungeon-found reagents & T0 identity:**
   - **Recommend:** Rare dungeon drop (`loot: { weight: 0.6, minDepth: 3 }`). Any living party member can pick it up, and `Call Back` consumes a reagent from the caster's pack first or any living ally's pack on the same floor. Unused dungeon-found reagents carried out on victory/retreat bank into town stock (up to cap, excess sold for Trophies). Gate dungeon drops in `lootTable` to runs where someone in the party knows a reagent-using ability — this avoids useless drops before unlocking Call Back and keeps T0 (`--compare origin/main`) at **0 hash diffs**.
   - *Alternative:* Always include it in the floor 3+ loot table (and document the expected T0 floor 3+ loot-stream shift).
4. **Revival weakness ("comes back weakened"):**
   - **Recommend:** Add a dedicated harmful status **`status.frail`** (*Frail*, 25 turns: `−2` damage, `−2` accuracy, `−1` armor, bypassing `statusResist` as a revival cost; note `status.shaken` is already used by ETH-202). Clear pre-death statuses on revival so DoTs (Poison/Burning) don't immediately re-kill the ally on the next tick.
   - *Alternative:* Reuse existing `status.weakened` (`−2` damage) for 20 turns (no new status def).
5. **Revival placement, vitals & reach:**
   - **Recommend:** Can target any fallen party member on the **same floor** regardless of distance/LOS (matching "a fallen ally on this floor", so stepping back for `no foe within 3` doesn't break targeting). Revives on their death tile (or nearest open non-blocking tile within 3 steps of it, else within 3 of the caster; the cast fails, spending nothing, when no tile is free). Restores HP to `Math.max(1, Math.floor(maxHp / 3))`, keeps remaining MP (clamped to max), resets energy to `0`, and keeps existing cooldowns and `floorUses`.
   - *Alternative:* Summon the revived ally directly onto an open tile adjacent to the Lorekeeper.
6. **AI behavior when low on MP:**
   - **Recommend:** Baseline `act.cast_ability` (and Healer/Warden/Hexer `act.tend_ally`) automatically cast Call Back as soon as a fallen ally is on the floor, no foe is within 3, and the Lorekeeper has 12 MP + a reagent (prioritized above normal heals and stairs). Don't add a special "wait/rest until 12 MP before taking stairs" rule (avoids stuck-timer edge cases).
   - *Alternative:* Add a rule so a Lorekeeper with a reagent and a fallen ally on a safe floor rests until 12 MP instead of leaving the floor without them.

### Decisions (Nate, 2026-12-06)
- **Swing by on the way out:** Fallen party members' locations stay known, and the AI diverts to a reachable fallen ally on the same floor even when `cond.heading_out` holds (`cond.can_revive_ally -> act.seek_fallen_ally` sits immediately above `cond.heading_out` in `BASELINE_RULES`). Anyone still fallen at run end remains permanently dead.
- **Town supplies & dungeon drops:** Calling salt (`item.calling_salt`, `'reagent'` category, weight `1`, stack `5`, value `100`) is stocked in Guild Hall **Supplies** (`profile.supplies`, cap `10`, **150 Trophies** each), packed `0–1` on Prepare (defaulting `1` when stocked and needed; Nate 2026-12-07: one packet a run for now, `maxPack: 1`, a later unlock may raise it to 2 or 3), and returned/banked (unused packed + dungeon-found) up to cap `10` on victory/retreat. Rarely spawns in the dungeon at depth 3+ via `REAGENT_PLAN_HOOK` (`REAGENT_FLOOR_CHANCE = 0.12`, `REAGENT_MONSTER_CHANCE = 0.1`) only when a party member knows a reagent-using ability.
- **Revival weakness (`status.frail`):** Dedicates a harmful status (*Frail*, `−2` damage, `−2` accuracy, `−1` armor, bypassing `statusResist`) lasting **20 turns or until leaving the floor** (`clearOnFloorChange: true`). Pre-death statuses are cleared on revival.
- **Touch range, placement & AI MP:** `range: 1` (`distance <= 1 && canSee`); revives on death tile or nearest open non-blocking tile (within 3 steps of the body, else of the caster; the cast fails when no tile is free) at `Math.max(1, Math.floor(maxHp / 3))` HP, keeping clamped remaining MP, `energy = 0`, preserved cooldowns and `floorUses`. No special calm-floor wait/rest-for-MP rule.
- **Save schema:** `STATE_VERSION` bumped to `49` (`RunConfig.townSupplies`, `RunConfig.supplyRoom`, `adventurerRevived` chronicle kind).

## Log
- 2026-11-24: Created from the progression discussion with Nate.
- 2026-12-04: Rescoped by Nate: resurrection is the Lorekeeper's healing-tree capstone, not a new class. Now depends on the talent engine (ETH-088); P3 → P2 since it is part of the Lorekeeper's trees. The file name keeps its old slug so links stay valid.
- 2026-12-04: Depends on ETH-203, the Lorekeeper trees item, which holds the capstone slot that this item fills.
- 2026-12-05: Stage 2 decided by Nate: Call Back works once a floor and needs a reagent, as drawn.
- 2026-12-05: Rest-of-M4 plan (Nate): assigned to Gemini as its third item.
- 2026-12-06: Started. Spec written for Nate (no code yet).
- 2026-12-06: Implemented Call Back (`ability.call_back`), Calling salt (`item.calling_salt`, town supplies slice + UI + dungeon drop hook), Frail (`status.frail`, `clearOnFloorChange`), fallen-ally targeting/AI seek rule, chronicle/log text, codex renderers, and design docs. Verified: `npm run check` (210 test files, 2560 tests passed), `npm run validate:content` (0 problems), `npm run build` (clean), T0 vs `origin/main` (0 gameplay metric delta; 7 victory hashes differ solely due to `+1` `BASELINE_RULES` `RuleRef.index` shift above `cond.heading_out`), 20-seed Lorekeeper smoke (20/20 wins, 0 deaths), and 200-seed soak (200/200 passed across 393,373 steps). Moved to `pending-review`.
- 2026-12-07: Addressed PR #187 review feedback: bumped `STATE_VERSION` to `49`, added `RunConfig.supplyRoom` overflow reagent sale in `itemSale` + `suppliesSettled` event + `history` slice v8 (`RunRecord.supplies`) + Run Summary line, clamped/tolerant `supplies` slice schema, Guild Hall Supplies shop gate, AI yielding to `cond.can_revive_ally` in stance/habit/scout rules, `--supplies ITEM:QTY,...` sim harness flag, and synced `docs/ARCHITECTURE.md` and backlog Files/Decisions.
- 2026-12-07: Second PR #187 review follow-ups: Rematch packs supplies only for chosen slots (no salt for random recruits, matching the first run); the Guild Hall pantry is closed while a run is active so returned and banked salt always has room; the revive walk uses Call Back's own quiet radius (`quietRadius`) measured from the touch tile; docs state the 3-tile placement limit and that the cast fails when no tile is free; the "no one knows" hint names the ability from data; `townSupplyProblems` reuses `CURRENCY_KEY`; `resurrection.test.ts` split into scene/main/edges files; added a history v7 load test.
- 2026-12-07: Nate: enter a run with at most 1 Calling salt for now (`maxPack: 1`; a later unlock may raise it to 2 or 3). Taken over from Gemini for the second-review fixes; verified (check, T0 identical apart from STATE_VERSION 49 hashes) and merged on Nate's word. Done.
