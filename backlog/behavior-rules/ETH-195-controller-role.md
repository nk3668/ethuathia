---
id: ETH-195
title: Controller role and Softens targets habit, with a stun status and the first control and debuff sources
type: feature
status: done
priority: P2
milestone: M3
epic: behavior-rules
size: M
depends_on: [ETH-193, ETH-194]
created: 2026-11-25
updated: 2026-11-25
---

## Summary
- The **Controller** role disables the biggest threat (stun, slow, blind), then moves on to the next threat once that one is locked down.
- The **Softens targets** habit applies a debuff before attacking.

The sim has no stun yet, and no adventurer ability applies a status on purpose, so this item also adds a stun status and the first `control` and `debuff` sources.

## Why
Nate asked for a role that prioritizes debuffing or disabling enemies (2026-11-25). Most real control abilities come with M4 classes; this item makes the role work now and proves the tag design (`CLAUDE.md` §5.2).

## Acceptance criteria
- [x] A **stun** status: the target loses its turns for a short time. A brief immunity after it ends prevents stunlock. It has Codex, tooltip and log text.
- [x] At least one `control` source and one `debuff` source an adventurer can use in M3, tagged per ETH-192. For example:
  - a thrown or consumable item (stun or blind)
  - Lorekeeper using its bolt with a slow or weaken rider
  - poison on a coated weapon

  Each source is reachable in a run (content reach check, ETH-143).
- [x] *Controller* targets the most dangerous foe that is not already disabled. Without a `control` source, it falls back to Damage and says so.
- [x] *Softens targets* uses a `debuff` source before attacking, at most once per target while the debuff lasts.
- [x] Monsters can be stunned. Monster use of stun is out of scope.
- [x] Hand-map sim tests: stun applies and expires, immunity works, the Controller switches targets, fallback. A 20-seed smoke run with a Controller in the party. `npm run check` passes.

## Log
- 2026-11-25: Created from the tactics design (Nate, 2026-11-25).
- 2026-12-03: Plan approved. Started. Decisions: the only source is the Lorekeeper kit (1 Thunderpod, 1 Hobbling tar); throws need no hit roll and draw no RNG; stun lasts 2 turns, Steadied 6, and Steadied blocks only stun; Lorekeeper stays a Healer by default; `--role` added to the sim tools; no Library gating (ETH-163).
- 2026-12-03: Implemented on `eth-195-controller-role`. Stun (`status.stunned`, 2 turns, then `status.steadied`, 6 turns, which blocks only stun) uses three optional StatusDef fields: `disables`, `then`, `blockedBy`. `step.ts` skips a stunned actor's turn, a possessed one's too. New `throw` action and `flask` item category: Thunderpod (`control`, stun) and Hobbling tar (`debuff`, speed ×0.6), both tagged `ranged` with `to: 'other'` effects; they never miss and draw no RNG. They are issued by the new `ClassDef.supplies` (Lorekeeper only, one each) and have no loot entry, so the reach check passes through `issuedItemIds`. Controller and Softens targets are in `src/sim/combat/controlRules.ts`; `--role` is added to `npm run sim`.
- 2026-12-03: Verification. `npm run check` passes (1851 tests). T0, `--seeds 20 --compare merge-base` with default flags: 0 of 20 state-hash diffs. Smoke, Lorekeeper party of 3, seeds 1-20: Controller 13 won, 7 wiped, 0 stalled; Controller plus Softens 12 won, 8 wiped, 0 stalled; default Healer 13 won, 7 wiped. Pods were thrown 59 times of 60 possible, tar 60 of 60. **`--class lorekeeper` sweeps change from this item** because of the supplies (and the same for any recruit party with a Lorekeeper), so compare them with that in mind.
- 2026-12-03: Review fixes (branch `eth-195-review-fixes`, after PR #147 merged). `act.disable_foe` no longer reads the pack itself (`carriesThrown` is gone): it finds sources only through `sourcesByTag`, like `act.soften_target`, so it never reads an unidentified item (§11.6), and it skips targets with a disabling status. Skipped notes now use the tag label like `act.use_ability` ("Controller: no controlling abilities, fighting normally"; "Softens targets: no weakening to use, attacking as normal"). New `suppliesProblems` content check on `ClassDef.supplies` (usable, in potion, flask, scroll or food); `checkRunConfig` start stock now allows flasks. The Codex status entry shows what a status blocks ("Blocks Stunned") instead of "No effect"; the class Codex entry and the Prepare class preview list supplies; thrown items read "makes the target Stunned for 2 turns". Tests: a vacuous test replaced by direct `sourcesByTag` asserts (checked: it fails if the `isThrown(def) === onSelf` line is removed), an indistinguishability test (unknown potions and scrolls give the same Controller decision; a flask is known by its category, so an `identified: false` flag on one changes nothing), thrown-flask enemy-target coverage in `abilityTags.test.ts`.
- 2026-12-03: Merged in PR #147; the review requesting changes arrived just before the merge and is addressed in the follow-up PR (review fixes). Status done.
