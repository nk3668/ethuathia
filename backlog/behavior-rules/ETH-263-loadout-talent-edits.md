---
id: ETH-263
title: Preserve talent edits when saving party loadouts
type: bug
status: ready
assignee: codex
priority: P2
milestone: M5.4.1
epic: behavior-rules
size: M
depends_on: [ETH-164, ETH-088]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Save the talents currently shown in Prepare even after editing a linked adventurer build.

## Why
Save a nine-point Vanguard build, reset it and spend one point. Save a party loadout and apply it. The slot returns to nine points because the loadout still references the old build.

## Acceptance criteria
- [ ] Reapply a party loadout saved after the nine-to-one-point edit and restore exactly one point.
- [ ] Cover resetting to zero and distinguish an intentional blank build from a legacy loadout without talent data.
- [ ] Keep unchanged links working and preserve the original named build when saving edited party settings.
- [ ] Unlink the slot immediately on a talent or tactics edit. Undoing every edit leaves the slot custom until the player explicitly reapplies the named build.
- [ ] Require confirmation before Update Build overwrites a named build. Identify the target and how many saved party loadouts reference it. Cancel leaves the build and its references unchanged.

## Notes
The review covered PRs #151, #165, #173 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/prepare/components/TacticsPanel.tsx](../../src/ui/prepare/components/TacticsPanel.tsx).

## Review decisions
1. **A.** Editing a linked adventurer's talents or tactics immediately changes that slot to Custom. Saving the party embeds its current settings. Keep other slots and the original named build intact.
2. **B.** Matching the original values again does not restore the link. Reapplying the build explicitly restores it.
3. **A.** A newly saved, intentionally empty build restores zero spent points for a matching class in Prepare. Preserve the existing talents when applying legacy tactics-only records with no explicit talent choice.
4. **B.** Add Update Build with confirmation alongside the existing Save Build action. Updating changes the named record used by linked party loadouts. Embedded copies remain independent.

Proposed interaction for Q1 and Q4 together. From a custom slot, let the player explicitly choose the named build to update without applying it first. Never infer an overwrite target from the first entry in the dropdown.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
- 2026-12-12: Nate selected A, B, A, B for Q1 through Q4. Design questions resolved. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 2 on `m541`. Nate will review the item spec before implementation.
