---
id: ETH-275
title: "Fix stash upgrade identify checks and equipStash chosen swap matching"
type: bug
status: done
assignee: antigravity
priority: P2
milestone: M5.4.1
epic: town-meta
size: M
depends_on: [ETH-245]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Check the adventurer's real pack for Identify scrolls and preferred weapons during stash upgrades, deposit the exact replaced item in equipStash, and allow Scrolls of Identify to target unidentified stash gear once the pack has nothing unidentified left.

## Why
Two stash equipment issues affect Quartermaster's Cache runs (`ETH-245`): (1) `ACT_STASH_EQUIP_UPGRADE` and `runStashPass` call `bestUpgrade` on `withPack(actor, [...stashItems(state)])`, hiding Scrolls of Identify (which cannot enter the stash) and Range-preferred weapons in the adventurer's real pack from `canIdentifyFirst` and `preferredAvailable`; and (2) `equipStash` (`src/sim/items/stashActions.ts:154-164`) appends replaced gear `old` to the pack and finds it by `instanceFingerprint`, which strips `chosen`, depositing a `chosen: 'keep'` duplicate instead of `old`.

## Acceptance criteria
- [x] Evaluate `canIdentifyFirst` and `preferredAvailable` against `actor`'s real pack when `ACT_STASH_EQUIP_UPGRADE` and `runStashPass` test stash gear.
- [x] Deposit the exact unequipped `old` item/index in `equipStash` without matching an identical pack copy that differs only by `chosen`.
- [x] Verify AI secrecy and `chosen: 'keep'` preservation with regression tests.
- [x] Allow `Scroll of Identify` (`identifyCandidates` / `ACT_USE_IDENTIFY` / `EFFECT_IDENTIFY`) to target unidentified gear in the party stash once the adventurer's own pack and worn gear have nothing unidentified left.

## Notes
Source: PR #231 (`ETH-245`, findings `S9-03`, `S9-05`).
- Files: `src/sim/items/stashRules.ts:69`, `src/sim/items/stashPass.ts:105`, `src/sim/items/stash.ts:193-195`, `src/sim/items/equipment.ts:294-296, 351-353, 464`, `src/sim/items/stashActions.ts:154-164`, `src/sim/items/inventory.ts:351-358`, `src/sim/items/actions.ts:328-331`, `src/sim/items/identifyTargets.ts`, `src/sim/items/rules.ts`.

## Spec

### Player-visible behavior
1. When evaluating party stash gear in `ACT_STASH_EQUIP_UPGRADE` and `runStashPass`, the AI respects known Scrolls of Identify and Range-preferred weapons carried in the adventurer's real pack (never blindly equipping unidentified stash gear while holding a known Scroll of Identify, and never swapping to an off-preference stash weapon when a preferred weapon is available in the real pack or stash).
2. When `equipStash` replaces worn gear while the adventurer's pack is full and overflows the replaced item into the stash, it deposits the exact unequipped item rather than matching an identical duplicate already in the pack marked `chosen: 'keep'`, preserving the player's `chosen: 'keep'` item in the pack.
3. With Quartermaster's Cache unlocked, `Scroll of Identify` (`ACT_USE_IDENTIFY` and `EFFECT_IDENTIFY`) can identify unidentified gear in the party stash in place once the adventurer's own worn gear and pack items have nothing unidentified left (respecting `Gear first`, so wearable stash gear is also identified ahead of pack consumables under `Gear first`).

### Scope & exact changes
1. **`src/sim/items/equipment.ts` (`bestUpgrade`, `evaluateUpgrade`, `weaponChoice`, `preferredAvailable`):**
   - Extend `bestUpgrade(state, entity, opts)` with an optional `candidates?: readonly ItemInstance[]` field (`const pack = opts.candidates ?? inventoryOf(entity); const extra = opts.candidates ?? [];`). Compute `verdicts` once and reuse them for slot selection and result construction.
   - Thread optional `extra: readonly ItemInstance[] = []` through `evaluateUpgrade` -> `weaponChoice` -> `preferredAvailable`.
   - `preferredAvailable(state, entity, pref, item, extra)` searches `[...inventoryOf(entity), ...extra, item]`, checking `weaponKindOf(it) === pref && wieldable(state, entity, it) && (it === item || passesIdentifyGate(state, entity, it))`.
   - `canIdentifyFirst(state, entity)` and `passesIdentifyGate(state, entity, it)` continue reading `inventoryOf(entity)` (the adventurer's real pack), preserving existing 3-argument callers (`upgradeSlot`, `heldUpgradeNotes`, `bestWieldSwap`, `salvage.ts`, tests).
2. **`src/sim/items/stashRules.ts` & `src/sim/items/stashPass.ts`:**
   - Replace `bestUpgrade(state, withPack(actor, [...stashItems(state)]), { swaps: true })` in `ACT_STASH_EQUIP_UPGRADE` (`stashRules.ts:69`) with `bestUpgrade(state, actor, { swaps: true, candidates: stashItems(state) })` (keep `withPack` for `ACT_QUAFF_STASHED` at line 94).
   - Replace `bestUpgrade(state, withPack(m, [...stashItems(state)]), { swaps: true })` in `runStashPass` (`stashPass.ts:135`) with `bestUpgrade(state, m, { swaps: true, candidates: stashItems(state) })`, and drop the now-unused `withPack` import at `stashPass.ts:18`.
3. **`src/sim/items/stash.ts` & `src/sim/items/stashActions.ts`:**
   - Import `clonePlain` from `../../core` in `src/sim/items/stash.ts` and export `depositInstance(state: RunState, actor: Entity, item: ItemInstance, emit: Emit, how: StashHow): void` (clones `item`, deletes `copy.chosen`, merges via `addToStacks(stashList(state), copy)`, emits `itemStashed`). Refactor `depositItem` to take from inventory and delegate to `depositInstance`.
   - In `STASH_ACTIONS.equipStash.execute` (`src/sim/items/stashActions.ts:155-164`), when `!fits && itemDef(old).weight * old.qty <= stashRoom(state) && isHandable(old)`, call `depositInstance(state, actor, old, emit, { ...howOf(actor, order, why), why: 'because the pack was full' })` directly instead of `addToInventory` + `instanceFingerprint` `findIndex` + `depositItem`. Drop the now-unused `instanceFingerprint` import at `stashActions.ts:17`.
4. **`src/sim/items/identifyTargets.ts` & `src/sim/items/rules.ts` (approved stash identify targeting):**
   - Import `{ livingMembers, stashItems, stashShare }` from `./stash` in `identifyTargets.ts` (cycle-free) and add `'stashWearable' | 'stashUnwearable'` to `IdentifyReason`.
   - When `stashShare(state) !== null && state.party.includes(actor.id)`, scan `stashItems(state)` for unidentified gear only (`!isItemIdentified(state, item) && isGearDef(item.def)` — never stash potions):
     - Partition by `livingMembers(state).some((m) => canWear(m, item))` where `canWear(m, item)` is `slotFor(m, item) !== null && trainingShortfall(m, item) === null`.
     - Sort `stashWearable` by `hiddenGearMargin` descending, breaking ties with `actor`-wearable ahead of ally-only-wearable (`(canWear(actor, b) ? 1 : 0) - (canWear(actor, a) ? 1 : 0)`), then stash order. Sort `stashUnwearable` by `hiddenGearMargin` descending.
   - For `opts.gearOnly === true` (`Gear first` habit), return `[...gear, ...stashWearable]`. Otherwise append `stashWearable` then `stashUnwearable` after own `gear`, `unknownType`, `knownType`, `unwearable` (and before `identifyStack`).
   - Add `identifyReasonText` cases (`'it sits in the party stash and may be worth wearing'` / `'it sits in the party stash and may sell better named'`) and update `ACT_USE_IDENTIFY.description` in `src/sim/items/rules.ts`.

### Edge cases
- Known vs unknown-type Scroll of Identify in real pack (unknown-type scroll must not leak or block stash upgrades).
- Range=`Back line` wearing melee weapon with: identified bow in real pack + stronger melee in stash; empty pack + both bow and stronger melee in stash; unidentified bow + known Scroll of Identify in real pack + identified melee upgrade in stash.
- `equipStash` with full pack and an identical `chosen: 'keep'` copy in pack (both AI and `order: true`), plus two-handed stash weapon replacing both `mainHand` and `offHand` with `chosen: 'keep'` copies in pack.
- `equipStash` when pack has room (`fits === true`) or when pack is full AND stash lacks room (`addToInventory` fallback).
- Stash `Scroll of Identify`: own pack items always come first in default order; stash gear is identified in place (`EFFECT_IDENTIFY` passes `stashItems` references, gear produces no `extras`), unblocking `ACT_STASH_EQUIP_UPGRADE` when uncursed and keeping cursed gear in the stash; `Gear first` targets `stashWearable` ahead of pack consumables and skips `stashUnwearable`; blessed (`potency >= 1.5`) scroll identifies both pack and stash gear; unowned stash leaves `identifyCandidates` unchanged.
- AI secrecy / indistinguishability (`docs/ARCHITECTURE.md` §11.6): mutating hidden fields (`enchant`, `blessing`, `enchantments`, `affixes`, `artifact`) on unidentified stash items (with and without a known Scroll of Identify in real pack) yields identical `chooseRule`, `identifyCandidates`, and `runStashPass` outcomes.

### Affected systems & save impact
- Pure `src/sim/items/` (`equipment.ts`, `stashRules.ts`, `stashPass.ts`, `stash.ts`, `stashActions.ts`, `identifyTargets.ts`, `rules.ts`) and `test/sim/` (`stash.test.ts`, `identifyTargets.test.ts`).
- No `SAVE_VERSION` or `STATE_VERSION` bump; deterministic and consumes no extra RNG.

### Verification & test plan
- Extend `test/sim/stash.test.ts` and `test/sim/identifyTargets.test.ts` covering every edge case and §11.6 hidden-property indistinguishability guard above.
- Gates: `npm run check` (`tsc -b`, `eslint .`, full Vitest + 30-seed soak), `npm run sim -- --seeds 20 --compare a2ad405` (`0` hash diffs with stash unowned), and a 10-seed Quartermaster's Cache smoke sim (`--party 2 --upgrades upgrade.bucket_brigade,upgrade.party_stash`). Extended 200-seed runs remain on hold.

### Open decisions
1. **API for passing stash items to `bestUpgrade` & `preferredAvailable` pool:** Option A (`candidates` option on `bestUpgrade`, searching real pack + `candidates` + `item` in `preferredAvailable` — **Approved**).
2. **How `equipStash` deposits replaced gear into the stash when the pack is full:** Option A (direct `depositInstance` helper in `stash.ts` without pack round-trip — **Approved**).
3. **Apply `canIdentifyFirst` in both `ACT_STASH_EQUIP_UPGRADE` and `runStashPass`:** Option A (both — **Approved**).
4. **Target unidentified stash gear with `Scroll of Identify` once the pack has nothing unidentified left:** **Approved** as part of `ETH-275`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Claimed by antigravity for M5.4.1 Wave 5 (`ETH-282` and `ETH-275`) targeting integration branch `m541` at `a2ad405`, on item branch `m541-eth-275` in `.claude/worktrees/m541-eth-275`.
- 2026-12-13: Nate approved spec decisions `Q1 = Option A`, `Q2 = Option A`, `Q3 = Option A`, and agreed to include stash `Scroll of Identify` targeting inside `ETH-275`. Proceeding to foreground implementation inside `.claude/worktrees/m541-eth-275`.
- 2026-12-13: Implemented `dcfe384` and opened PR #249 targeting `m541`. Verified `npm run check` (`tsc -b`, `eslint .`, 268/268 test files / 3,223/3,223 tests, 77.16s), `npm run sim -- --seeds 20 --compare a2ad405` (0 metric deltas, 20/20 identical state hashes), and `npm run sim -- --seeds 10 --party 2 --upgrades upgrade.bucket_brigade!,upgrade.party_stash!` (10/10 victories, 0 deaths, 0 invariant errors). Extended 200-seed runs deferred per `WORKFLOW.md`. Marked `pending-review`.
- 2026-12-13: Post-opening self-review of PR #249 (`gh pr view`, `gh pr checks`, `gh pr diff`) at `c762d85` found zero functional or §11.6 secrecy issues against the approved spec or acceptance criteria; fixed 2 minor test formatting glitches in `test/sim/stash.test.ts` and `test/sim/identifyTargets.test.ts` (`58e4964`) and re-ran `npm run lint` and `npx vitest run test/sim/stash.test.ts test/sim/identifyTargets.test.ts` (`2/2` files, `49/49` tests passed, `4.77s`). Zero remaining actionable findings.
- 2026-12-13: Addressed Codex review feedback on PR #249: preserved queued stash withdrawals and pending immediate stash orders across in-place identification in `src/sim/items/effects.ts` (`stashOrdersBoundTo` / `resolveStashOrderIndex`), excluded `chosen: 'keep'` pack weapons from `preferredAvailable` in `src/sim/items/equipment.ts`, clarified `HABIT_GEAR_FIRST` stash targeting in `src/content/tacticsHabits.ts`, and added regression tests in `test/sim/stash.test.ts` (solo/cross-member queued withdrawals, two initially identical copies, pending immediate `unstash`/`equipStash` with ordinary validation, and pinned vs unpinned `Back line` pack weapons in `bestUpgrade`, `ACT_STASH_EQUIP_UPGRADE`, and `runStashPass`). Verified `tsc -b`, `eslint .`, all `268/268` test files (`3,225/3,225` tests via `vitest run --maxWorkers=4`), `git diff --check`, 20-seed `--compare a2ad405` (`0` deltas, `20/20` identical state hashes), and 10-seed Quartermaster's Cache smoke run (`10/10` victories, `0` invariant errors).
- 2026-12-13: Nate authorized merging [PR #249](https://github.com/nk3668/ethuathia/pull/249) (`1b77493`) into m541 after all three Codex review points were addressed. Merged origin/m541 (8ca3d22) into m541-eth-275 and re-verified `tsc -b`, `eslint .`, full Vitest via `npx vitest run --maxWorkers=4` (268/268 test files, 3,243/3,243 tests passed, 135.87s), `npm run sim -- --seeds 20 --compare 8ca3d22` (0 metric deltas, 20/20 identical state hashes), and `npm run sim -- --seeds 10 --party 2 --upgrades upgrade.bucket_brigade!,upgrade.party_stash!` (10/10 victories, 0 deaths). Extended 200-seed runs remain deferred per WORKFLOW.md. Closed ETH-275 and completed M5.4.1 Wave 5 (ETH-282 in #248 and ETH-275 in #249); next planned wave is Wave 6 (ETH-265 and ETH-277).
