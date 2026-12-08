---
id: ETH-206
title: Ability bar on the party card, and casting and throwing while possessed
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-208]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-07
---

## Summary
The party card shows each adventurer's abilities with their cooldowns and MP costs. A possessed adventurer can cast them from the keyboard, picking a target on the map. The same target picker also lets a possessed adventurer throw flasks.

## Why
`CLAUDE.md` §5.4: a possessed adventurer has full roguelike controls. Today the pack buttons cover equip, take off and use only. There is no targeting UI, so a possessed adventurer can't throw, and couldn't cast an ally or enemy ability. §8: every number and icon has a tooltip, and color alone never carries meaning.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): the keys and the picker's flow
- [x] **Ability row** on each party card: one entry per ability, with its name or glyph, the turns of cooldown left and the MP cost as text, and a ready or not-ready state that doesn't rely on color. Tooltips give the full ability text, the same as the Codex.
- [x] **Keys for casting while possessed.** Digits 1–5 are already bound to speed (`src/ui/input/keymap.ts`), so the spec picks other keys (e.g. a cast key that opens a list, or Shift with a digit). The keyboard help and the Options key list show them.
- [x] **Target picker:** after choosing an ability or a thrown item, the player moves a cursor over valid targets (keyboard and mouse), sees the range and area, and confirms or cancels. Invalid targets say why.
- [x] **Possessed Throw:** thrown items (`usable` leaves them out today, `src/sim/items/index.ts`) can be thrown through the picker.
- [x] **Possessed Fire:** an adventurer with a ranged weapon (ETH-208) shoots a target chosen with the picker.
- [x] Respects `prefers-reduced-motion`. Works at tablet width.
- [x] UI tests for the row, the keys and the picker. Check it in `npm run dev` with no console errors.

## Spec (approved by Nate, 2026-12-07)
- **Read-only sim/snapshot additions:** `AbilityView` exposes resolved `range`, `radius`, `maxCooldown`, and `usedThisFloor?: true`; `ItemView` exposes `throwable?: true`; `describePlayerAction` names the ability/item/weapon and target for `cast`, `throw`, and `shoot`.
- **Ability bar on the party card:** Shown on every living full party card below statuses (active abilities first, triggered passives after), with non-color-only state borders and text cues, full Codex `ExplainCard` tooltips + live talent deltas/readiness/blocker footer, clickable slots when possessed, and a brief cast/trigger flash (`prefers-reduced-motion` safe).
- **Keys & help:** `Shift+1`–`9` cast active slots (`Digit1`–`5` restricted to `shift: false`), `M` opens the ability palette, `R` opens the ranged `shoot` picker, `T` opens the `throw` picker (or flask chooser when carrying 2+), and `?` (`Shift+/`) opens the Keyboard Shortcuts modal. `CONTROL_GROUPS` feeds both the modal and the Options Controls section.
- **Target picker:** Self-abilities cast immediately; `alliesAround`/`enemiesAround` open a 1-step area preview + confirm; `enemy`/`ally`/`tile` auto-snap to the best/nearest valid target using exact per-actor FOV (`computeFov` intersected with `snapshot.floor.visible`). Supports keyboard cursor, `[`/`]` target cycling, `Enter`/click/re-press confirm, `Esc`/right-click cancel, live tactical warnings (status immunity/`blockedBy`, already active, point-blank penalty, `'both'` zone friendly fire), and canvas overlays in `MapRenderer`.
- **Pack & tablet:** Possessed pack shows `Shoot` on worn ranged weapons and `Throw` on flasks; narrow screens (`< 1000px`) show a slim Possessed Action Strip on the map.

## Notes
- The sim side already exists: `PlayerActionCommand` queues any parsed `ActionRequest`, and ETH-037 makes casting a normal action. This item is UI only; if it needs a sim change, raise it first.
- `describePlayerAction` (`src/sim/ai/possession.ts`) should name the ability in the log line.

## Log
- 2026-12-04: Created when ETH-037 was split (M4 plan with Nate). Possessed throwing was an M3 follow-up idea (ETH-195).
- 2026-12-04: Also covers possessed firing of the ranged weapons from ETH-208.
- 2026-12-07: Spec approved by Nate and started on `eth-206-ability-bar-possessed-casting`.
- 2026-12-07: Implemented on `eth-206-ability-bar-possessed-casting` (`PartyAbilities.tsx`, `src/ui/input/{keymap,targeting,actions,useKeymap}.ts`, `TargetingHud.tsx`, `PossessedStrip.tsx`, `KeyboardHelpModal.tsx`, `OptionsPanel.tsx`, `PartyPack.tsx`, `MapRenderer.ts`/`scene.ts`/`MapCanvas.tsx`, plus read-only snapshot/trace additions in `snapshot.ts`, `items/index.ts`, and `possession.ts`). Verified `npm run typecheck`, `npm run lint`, `npm run build`, 20-seed `npm run sim -- --seeds 20 --compare main` (0 hash deltas), `npm run dev` HTTP 200 probe, and new tests in `test/sim/possessionDescribe.test.ts`, `test/ui/abilityBar.test.tsx`, and `test/ui/targeting.test.tsx`. Moved to `pending-review`.
- 2026-12-07 (PR #188 review, Claude): `AbilityView.blocker` now carries the sim's own `castBlocker` (the bar, palette and strip read it, so #187's reagent check will flow through); `shootInfo` matches `shotRange`; Esc clears the stale notice; `targeting.ts` split into `targeting`/`targetSight`/`targetEval` and the map overlay moved to `targetOverlay.ts` (colors from design tokens); picker work cached per (snapshot, targeting) in `targetPreview.ts`; `TargetingHud` and `PossessedStrip` no longer subscribe to the whole snapshot; `?` and the palette's letters match by `event.key`, Shift+digit switches ability while aiming, Space pauses with the palette open, the palette takes focus. The `fallenAlly` target waits for #187.
- 2026-12-07 (after #187 merged): merged main; `fallenAlly` is a picker mode (`TargetMode`): valid targets are fallen party members on the floor within range and in the caster's sight (`fallenBodiesIn`, as the sim's `validTargets`), the body tile is marked, the banner names "(fallen)", and confirm sends the plain cast. With no body in reach the cast shows "No fallen ally within N tile(s) to call back"; the sim's blocker (no Calling salt, used on this floor, MP) shows through `AbilityView.blocker` (`snapshot.ts` passes the state to `castBlocker`). "No foe within 3 tiles" is an AI-only `useWhen`, not a sim block, so a possessed player may cast regardless. Tests in `test/ui/targeting.test.tsx`.
- 2026-12-07 (review fixes): Addressed 5 review findings (`PartyAbilities.tsx` fine-grained selector via `abilityBlockerFrom`, `usedThisFloor` & Silenced-over-low-MP `chipState` precedence, suppressing map hover outline & tooltip while targeting in `MapCanvas.tsx`, `M`/`T` palette toggle in `useKeymap.ts`, and updated `Possession` tooltip in `TopBar.tsx`), plus new test coverage. Filed `ETH-222` for M4 in-run engagement HUD additions.
- 2026-12-07: Taken over from Gemini for the review fixes (Sonnet agent, supervised); merged main after ETH-173 and added the `fallenAlly` picker. Verified (check 2601, typecheck, build, T0 byte-identical vs 608c0b6) and merged on Nate's word. Done.
