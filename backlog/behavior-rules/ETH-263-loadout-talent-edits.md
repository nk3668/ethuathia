---
id: ETH-263
title: Preserve talent edits when saving party loadouts
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4.1
epic: behavior-rules
size: M
depends_on: [ETH-164, ETH-088]
created: 2026-12-12
updated: 2026-12-13
---

## Summary
Save the talents currently shown in Prepare even after editing a linked adventurer build.

## Why
Save a nine-point Vanguard build, reset it and spend one point. Save a party loadout and apply it. The slot returns to nine points because the loadout still references the old build.

## Acceptance criteria
- [x] Reapply a party loadout saved after the nine-to-one-point edit and restore exactly one point.
- [x] Cover resetting to zero and distinguish an intentional blank build from a legacy loadout without talent data.
- [x] Keep unchanged links working and preserve the original named build when saving edited party settings.
- [x] Unlink the slot immediately on a talent or tactics edit. Undoing every edit leaves the slot custom until the player explicitly reapplies the named build.
- [x] Require confirmation before Update Build overwrites a named build. Identify the target and how many saved party loadouts reference it. Cancel leaves the build and its references unchanged.

## Notes
The review covered PRs #151, #165, #173 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/prepare/components/TacticsPanel.tsx](../../src/ui/prepare/components/TacticsPanel.tsx).

## Review decisions
1. **A.** Editing a linked adventurer's talents or tactics immediately changes that slot to Custom. Saving the party embeds its current settings. Keep other slots and the original named build intact.
2. **B.** Matching the original values again does not restore the link. Reapplying the build explicitly restores it.
3. **A.** A newly saved, intentionally empty build restores zero spent points for a matching class in Prepare. Preserve the existing talents when applying legacy tactics-only records with no explicit talent choice.
4. **B.** Add Update Build with confirmation alongside the existing Save Build action. Updating changes the named record used by linked party loadouts. Embedded copies remain independent.

Proposed interaction for Q1 and Q4 together. From a custom slot, let the player explicitly choose the named build to update without applying it first. Never infer an overwrite target from the first entry in the dropdown.

## Approved implementation spec

### Prepare and saved loadouts

- Share the temporary per-slot link state across Prepare's Tactics, Talents and
  Party panels. Clear the edited slot's link in the same action that changes its
  tactics or spends, removes or resets talent points. Reset to class defaults
  clears the affected slots' links. Changing class, including switching to
  Random and back, clears the link. Party stance, formation, race and stamp
  changes keep links intact. Display **Custom** on unlinked chosen-class slots.
- Applying a named build, saving a new named build or applying a referenced
  party slot establishes its link. Applying an embedded slot makes it custom.
  An edited slot stays custom even if later edits restore the original values.
  Save a party loadout with references for linked slots and snapshots of the
  current playable tactics and talents for custom slots. Random slots still
  play class defaults, and their snapshots carry no talent choice.
- On Prepare, applying a newly saved zero-point snapshot clears talents for an
  exact class match with Training Grounds owned. Evaluate talent-gated tactics
  against the empty build after clearing. A missing talent payload leaves the
  slot's existing talents in place. A zero-rank capture before Training Grounds
  opens leaves talent data absent. Preserve the current behavior for nonempty
  ranks, including class, budget, prerequisite and unlock checks and skipped
  option notices. The active-run Tactics panel stays tactics-only on apply.

### Update Build

- Add **Update Build** beside **Save build…** in Prepare. Reuse the inline
  controls for an explicit target choice and confirmation. The target picker
  starts with no target, even when the Apply picker displays a build. Identify
  the chosen build by name and distinguish duplicate names when needed. Show the
  number of distinct saved party loadouts referencing it, including zero. Two
  slots in one saved party loadout count once. Keep the confirmation tied to the
  chosen ID and validate that it still exists and is eligible on confirm.
- Confirmation replaces the target's tactics and talent snapshot with the
  current slot settings under the same ID and name. It works at the saved build
  limit because it creates no record. Existing saved party references use the
  updated build the next time they are applied. Embedded copies retain their
  original values. Cancel leaves the build, current choices and references alone.
- **Target eligibility.** Recommend offering builds of the slot's class and
  unscoped legacy builds. An explicitly selected legacy target becomes scoped
  to this class, so its talents apply to that class only. Limiting the picker to
  class-tagged builds would leave players unable to update older named records.
  Allowing an overwrite of another class's build could surprise the player when
  applying existing party loadouts. Show class scope in the target choice.
- **Current Prepare links after confirmation.** Recommend keeping the current
  choices in every slot and clearing current links to the overwritten build
  when its snapshot changes. A custom slot stays custom until Apply. Links to
  other builds stay intact. Refreshing every linked slot would change choices
  outside the editing slot. Keeping those links would let the next party save
  reference settings the slot never received. Automatically linking the editing
  slot would make an overwrite also act as Apply.

### Affected systems and saves

Use Prepare's shared screen state for link provenance, the existing build and
loadout apply paths, and a profile-store update backed by the loadouts API. Keep
the existing build deletion fallback, which embeds a copy in referring party
loadouts. Update the shared help text for Prepare builds and linked slots.

**Legacy talent format.** Recommend making saved `talents` optional and moving
the `loadouts` slice from v1 to v2. Migrate old empty placeholders to absence
in both named builds and embedded party slots. Under the previous format all
empty maps meant “leave current talents alone,” even with a class tag. Preserve
positive-rank maps, IDs, links and names. A v2 empty map explicitly clears ranks
for its matching class. Alternatively keep the mandatory rank map and add an
explicit blank marker. That makes the old maps readable as stored, with an
additional field and a slice change to represent the same three states. The
optional map matches the existing Prepare slot type. The save envelope and
simulation state versions stay at their current values.

### Verification

- Drive the real Prepare panels with a nine-point Vanguard in a linked slot.
  Reset and spend one point, save the party, alter the slot and reapply. Verify
  exactly one restored point, the original named build's nine points and an
  untouched slot's reference. Repeat for zero points. Cover a tactics edit,
  undoing an edit, explicitly reapplying, and switching classes and back.
- Decode a v1 save with named and embedded tactics-only records, including a
  class-tagged empty map, and verify their application preserves spent points.
  Round-trip a v2 explicit blank and check matching-class clear, wrong-class and
  in-run preservation, starter and Random slots, and removal of an incompatible
  talent-gated tactic. Keep nonempty saved ranks and existing refs readable.
- Verify Update Build with no target, explicit selection from a custom slot,
  zero, one and multiple affected loadouts, duplicate refs in one loadout,
  cancellation and confirmation. Check that the ID and name are preserved,
  linked records see the update on Apply, embedded records keep their snapshot,
  and another current slot retains its displayed choices after unlinking.
- Run focused meta, UI and harness tests and `npm run check`. Inspect the Prepare
  flow and confirmation in the browser and check the console. The headless tool
  uses the shared loadout resolver, so run the 20-seed identity comparison
  against the item base with a starter loadout. Extended 200-seed runs remain
  on hold.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
- 2026-12-12: Nate selected A, B, A, B for Q1 through Q4. Design questions resolved. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 2 on `m541`. Nate will review the item spec before implementation.
- 2026-12-13: Codex claimed ETH-263 first in M5.4.1 Wave 2 (ETH-263 then ETH-264) on `m541-eth-263` in `.claude/worktrees/m541-eth-263`, targeting `m541` at `abbdc2f`. GPT-6.2 Sol is drafting the spec for Nate’s approval. ETH-264 remains ready.
- 2026-12-13: Drafted the implementation spec for Nate's approval. The talent editor bypasses the Tactics panel's local link state, and the v1 loadouts slice uses empty maps for records that leave talents alone.
- 2026-12-13: Nate approved the spec at `10206be`, including explicit zero-point snapshots, the Update Build target and confirmation, and unlinking current slots that reference a changed build.
- 2026-12-13: Implemented Prepare link tracking, the v2 loadouts slice and Update Build. Passed typecheck, lint and 66 focused tests across five meta, UI and harness files. Browser, full-suite and T0 verification are pending.
- 2026-12-13: Nate requested parallel Wave 2 specs. ETH-264 has a separate branch and awaits approval. [PR #242](https://github.com/nk3668/ethuathia/pull/242) targets `m541` for ETH-263. The loadouts slice moves to v2 and preserves old empty maps as tactics-only records. Save envelope and simulation versions stay unchanged.
- 2026-12-13: At `62204ae`, all 66 focused tests and `npm run check` passed (3,184 tests in 267 files). All 20 Careful loadout hashes matched `abbdc2f`. Extended 200-seed runs remain on hold. Edge reproduced the original nine-point result, then restored one point for the edited party and nine for the linked build after the fix. Cancel preserved nine, Confirm updated to one, and a blank restored zero. No console errors or horizontal page overflow at 1440 or 980 pixels.
- 2026-12-13: Self-reviewed the published diff at `62204ae` against `m541` (`abbdc2f`) and the approved spec. Verified the published patch matched the tested changes, including link handling, legacy migration, target confirmation and regression coverage. No actionable findings, review comments or CI checks were present. Awaiting independent review.
- 2026-12-13: Gemini independently approved [PR #242](https://github.com/nk3668/ethuathia/pull/242) at `6ad154a` with no blockers and verified all 3,184 tests. Nate authorized merge into `m541`. The three optional suggestions remain outside this approved change. ETH-264 remains open in Wave 2.
