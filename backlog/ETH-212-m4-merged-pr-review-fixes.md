---
id: ETH-212
title: "M4 review fixes: ETH-208 ranged weapons, ETH-207 Mastery summary and ETH-037 ability engine"
type: bug
status: done
priority: P2
milestone: M4
epic: none
size: M
depends_on: [ETH-037, ETH-207, ETH-208]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
Addresses post-merge review findings from Claude's recently merged M4 PRs: **ETH-208** (PR #159 ranged weapons edge cases, UI/trace/log polish, and §11.6 guards), **ETH-207** (PR #160 Guild Hall Field Instructors / Mastery summary snapshot & breakdown wording), and **ETH-037** (PR #161 ability engine preference comparators, non-damaging aggro alerts, point-blank strike penalty, and `resolveAbility` consistency).

## Why
PR #158 (ETH-182), PR #159 (ETH-208), PR #160 (ETH-207), and PR #161 (ETH-037) all merged in rapid succession on 2026-12-04. PR #158 addressed all review items prior to merge, while PR #159 merged right as Gemini posted its review ([PR #159 comment](https://github.com/nk3668/ethuathia/pull/159#issuecomment-7421662805) and [addendum](https://github.com/nk3668/ethuathia/pull/159#issuecomment-7421742635)), and PR #160 / PR #161 left several small correctness, UI, and ETH-088 seam issues on `main`. Collecting these fixes into one tracked M4 item keeps M4 clean before ETH-205, ETH-206, and ETH-088 build on top of them.

## Acceptance criteria

### ETH-208 — Ranged weapons equip logic & urgent overload swaps
- [x] **`weaponChoice` / `evaluateUpgrade` / `bestWieldSwap` (`src/sim/items/equipment.ts`):**
  - Include the evaluated candidate `item` itself when checking whether a preferred-kind weapon is available, so floor items tested by `wantsItem` (`src/sim/items/inventory.ts`) for an overloaded Back-line adventurer wearing melee are recognized as upgrades.
  - Only suppress same-kind upgrades when a preferred-kind pack weapon can actually be equipped now (passes the identify gate), so carrying an unidentified bow past its risk margin does not block identified melee upgrades.
  - Respect `preferredWeaponKind` when `mainHand` is empty (in both `weaponChoice` and `bestWieldSwap`) so a bare-handed Back-line adventurer prefers equipping their ranged weapon first.
  - Run the cursed-slot check after `weaponChoice` so a cursed melee weapon emits no spurious `held` note for a wrong-kind or un-wieldable bow (including while wearing a shield), while a Back-line adventurer with a cursed staff still gets a `held` note for their Sling; also emit the two-hander shield `held` note when wearing a one-handed Sling + shield while carrying a two-handed Shortbow.
  - Format `gain` in `evaluateUpgrade` with an explicit sign check (matching `expected`), so negative `knownGainPoints` on cross-kind swaps never formats as `gain +-0.4`.
- [x] **`ITEMS_BASELINE_URGENT` (`src/sim/items/rules.ts`):** Skip cross-kind swaps (`up.swap`) in the `cond.overloaded -> act.equip_upgrade` urgent path (or require urgent equips to strictly reduce pack weight) so an overloaded adventurer never swaps weapons ahead of `act.flee` or increases pack weight by taking off a heavier weapon.

### ETH-208 — UI, Prepare kit preview, trace, log & §11.6 guards
- [x] **Prepare kit preview (`src/ui/prepare/components/PartyPanel.tsx`):** Resolve the enchanted/stamped main-hand weapon from the slot's Range pick to match `createRun`/`giveKit` (a neutral/Front-line Outrider previews `Skinning knife +1` rather than `Shortbow +1`, and a Front-line Lorekeeper previews its staff), and show ranged weapon range and two-handedness in the Prepare preview.
- [x] **Point-blank trace (`src/sim/combat/rules.ts`, `ACT_ATTACK_ADJACENT`):** When `wieldedRanged(actor) !== null`, trace adjacent shots as point-blank (`−2 accuracy`) instead of plain `"Attack: attacking ..."`.
- [x] **Possessed pack Equip buttons (`src/ui/shell/PartyPack.tsx`):** Show `"Replaces your shield"` in the Equip tooltip when equipping a two-handed bow over an uncursed shield; use `disabledReason` when equipping a two-hander over a cursed shield or when equipping a shield while wielding a two-hander (e.g. `"The Shortbow takes both hands: take it off first."`); display `handsTag` on carried pack items as well as worn slots.
- [x] **Combat log weapon mention (`src/ui/shell/logText/combat.ts`):** Render `e.weapon` via `mention(...)` (`Explain` tooltip) for consistency with `thrown`.
- [x] **Content validation & missing §11.6 / spec guards:**
  - Validate in `src/content/itemTypes.ts` (`test/content/content.test.ts`) that `range` and `twoHanded` gear types are main-hand weapons (`category === 'weapon'`, `slots` includes `'mainHand'`, positive integer `range`).
  - Extend `test/sim/enchantIdentify.test.ts` with AI secrecy tests for unidentified `item.sling` and `item.shortbow` (including Back-line cross-kind swap evaluation).
  - Add UI test coverage in `test/ui/logText.test.ts` (ranged `attacked`/`missed` log wording), `test/ui/codex.test.tsx` (Codex `Range`/`Hands` fields), and `test/ui/shell.test.tsx` (`PartyPack` ranged/two-handed tags and disabled Equip states).
  - Fix `'never trades a ranged weapon for a melee one on stats alone at Front line'` in `test/sim/rangedWeapons.test.ts` (currently compares two melee weapons) to test rejecting a strictly stronger ranged weapon at Front line and a strictly stronger melee weapon at Back line, and add tests for a cursed shield blocking a bow, Focus selection across multiple shot targets, and `act.hold_range` stepping back / falling through to `act.shoot`.

### ETH-207 — Mastery run summary snapshot & breakdown wording
- [x] **Immutable run-end Mastery snapshot (`src/ui/shell/RunSummary.tsx`, `src/ui/stores/runStore.ts`):** Snapshot the banked `ClassMasteryGain[]` (or the pre-bank `masteryBonusPercent` / pre-bank Mastery levels) when `App` banks the run and calls `runEnded`, so dismissing the Run Summary (`Review log`), buying or resetting *Field Instructors* in Town, and reopening the summary from `RunOverBanner` cannot retroactively change the displayed `xp` or `levelBefore`.
- [x] **Data-driven breakdown wording (`src/ui/shell/masteryText.ts`, `masteryBreakdown`):** Replace the hardcoded `"Field Instructors"` label with wording read from `CAPACITY_INFO.masteryBonus` (or generic `"Mastery bonus"`), and show the bonus percentage inline on each term line (e.g. `Floors reached: 3 × 25 (+30%) = 98`) instead of printing a contradictory `3 × 25 = 98` product line.

### ETH-037 — Ability engine completion & seams
- [x] **Target preferences (`src/sim/abilities/candidates.ts`, `PREFERRED` / `pickTarget`):** Implement the three stubbed `AbilityPreference` comparators (`lowestHp`, `strongest`, `nearest`) that currently return `() => false`, with tests covering abilities that set `prefer: ['strongest']` (e.g. *Sunder*), `'lowestHp'`, or `'nearest'`.
- [x] **Wake targets on non-damaging abilities (`src/sim/abilities/cast.ts`, `runCast`):** Call `alertMonsterOnDamage` for living hostile targets hit by `applyStatus` and `pushBack` effects (per ETH-037 Spec §6), not only `effect.kind === 'damage'`, so controls and debuffs wake unalerted monsters.
- [x] **Trace status display name (`src/sim/abilities/useWhen.ts`, `judgeClause`):** In `lacksStatus`, format `STATUSES.get(c.status).name` instead of raw id (``without ${c.status}``).
- [x] **Point-blank penalty on ranged ability strikes (`src/sim/abilities/neighbours.ts`, `strikeBlow`):** Apply `POINT_BLANK_PENALTY` when a `ranged` weapon ability strikes an adjacent foe (`distance(actor.pos, target.pos) <= 1`).
- [x] **Single-resolver consistency (`src/sim/ai/abilities.ts`, `src/sim/abilities/triggers.ts`, `src/sim/abilities/state.ts`):**
  - Sort `abilitySources` by resolved `c.res.mp` and `c.res.cooldown` (not raw `def.mp`/`def.cooldown`).
  - Read `resolveAbility(state, holder, def).radius` in `interceptFall` (not raw `def.radius`).
  - Check `cooldowns[id]` in the `combat.abilities` invariant against the resolved cooldown cap (`Math.max(def.cooldown, resolveAbility(...).cooldown)` or an explicit resolver helper) so cooldown-modifying talents cannot trip or bypass the invariant.
- [x] **Combat log tooltip for `pushedBack` (`src/ui/shell/logText/combat.ts`):** Wrap pushed monster names with `mention(e.actorDef, ...)` so they carry Codex `Explain` tooltips like `attacked`, `died`, and `guarded`.

## Notes
- **PR #158 (ETH-182):** Reviewed prior to merge; all 5 findings (3-decimal precision in `exactText`/`signed`, `_epic.md` checkbox, `stepText` `f.min !== 0` guard, `scaling.ts` using `formulaValue`, Log wording) were fixed in `8f0a4bb` before merge, leaving no open items.
- **T0 & soak verification:** When building these fixes, verify `npm run check` passes and check T0/smoke behavior for any combat/item/ability AI changes.

## Log
- 2026-12-04: Created from Gemini (Antigravity) review of Claude's recently merged M4 PRs (#158 ETH-182, #159 ETH-208, #160 ETH-207, #161 ETH-037).
- 2026-12-04: Renumbered from ETH-211 to ETH-212 (Nate): PR #163 (ETH-035) had already filed ETH-211 for tradeoff gear. Next ID is ETH-213.
- 2026-12-05: Started (Claude Sonnet, branch eth-212-review-fixes).
- 2026-12-05: Built (Claude Sonnet, branch eth-212-review-fixes), pending review. `npm run check` green (176 files, 2204 tests). T0 (20 seeds, default party, vs d9bb368): 0 hash diffs. Smoke (20 seeds, party 3, vanguard + lorekeeper + outrider): every outcome metric identical; 1 seed (seed 1) ends with a different state hash, from the new "shooting ... point-blank" trace line on `act.attack_adjacent` for a ranged wielder (confirmed by reverting only that text: hash returns to the base's). Notes: `interceptFall` already read `resolveAbility(...).radius` on main, so it needed no change; the cooldown cap is now the exported `cooldownCap` in `src/sim/abilities/state.ts` (max of the def's and the resolved cooldown) for ETH-218. The urgent overloaded rule is `act.equip_upgrade` with `params: { swaps: false }`.
- 2026-12-05: Reviewed and verified by Claude (Opus): `npm run check` green (2204 tests); T0 (20 seeds vs origin/main): all 20 state hashes identical. UI changes covered by jsdom tests and a dev-browser look after merge. Merged in PR #172; done.
