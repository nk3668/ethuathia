---
id: ETH-196
title: Tactics panel, party-card intent and the Prepare tactics column
type: feature
status: done
priority: P1
milestone: M3
epic: behavior-rules
size: M
depends_on: [ETH-162]
created: 2026-11-25
updated: 2026-12-03
---

## Summary
The UI for tactics:
- a **Tactics** tab (replacing the planned Rules tab) with party stance and formation, plus one row per adventurer with role, range and focus pickers and habit slots
- the same pickers in the Prepare screen's "Loadout & tactics" column
- party cards showing each adventurer's role and the option behind the current intent

## Why
Swapping tactics mid-run is the main way to interact during a run (`CLAUDE.md` §2, §5.2, §8). The mock-up is in `docs/VISUAL-DESIGN.md` §5.1.

## Acceptance criteria
- [x] The Tactics tab follows `docs/VISUAL-DESIGN.md` §5.1. Changes send `setTactics` and take effect on the next decision, mid-run included.
- [x] Locked options are greyed, with a padlock and the Library node that unlocks them. Habit slots show used / total, and exclusive pairs explain why one is disabled.
- [x] Each option's tooltip covers what it does, the ability tags it uses, this run's hit count, and the fallback when the adventurer lacks the tag.
- [x] Party cards show "Name · Role" and the intent with its option ("mending Bram · Healer"). AI log lines name the option.
- [x] The Prepare screen sets the same picks before a run, with "Reset to class defaults".
- [x] Keyboard accessible and never color-only. Checked in `npm run dev` with no console errors. `npm run check` passes.

## Log
- 2026-11-25: Created from the tactics design (Nate, 2026-11-25).
- 2026-12-03: Started. Design call to confirm with Nate: an option unlocked in Town during a run is pickable at once, while habit slots stay at the run's config value (the sim enforces them).
- 2026-12-03: Implemented (Claude), pending review. Snapshot carries each member's picks and the run's habit slots (snapshot only, T0 0/20 diffs). Hit counts are a UI-side tally of option-tagged ruleFired events (simStore.optionHits); formation, range and focus tooltips say they shape every decision. Locks read generically from upgrade unlock grants of tactic ids, so they light up when ETH-163 lands. Rules tab renamed Tactics (old remembered tab maps over). PartyColumn split in its own refactor commit.
- 2026-12-03: Reviewed by Claude (npm run check, T0 0/20). Merged in PR #146. Status done.
