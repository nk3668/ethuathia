---
id: ETH-355
title: Fix the names and Codex text of Roused return-trip monsters
type: bug
status: idea
priority: P2
milestone: M5.6
epic: codex-tooltips
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
Monsters scaled up for the Underfold's return trip get awkward names, and the Codex says such monsters do not exist.

## Why
- `buildScaledLocalSurgeOverlay` (`src/sim/combat/encounterSurge.ts`) sets the title "the Roused" without a proper name. `nameOf` (`src/sim/ai/navigate.ts:217`) and `who` (`src/ui/shell/logText/combat.ts`) lowercase the whole name and add an article, giving "the gloam rat the roused".
- The Codex dungeon entry (`src/ui/codex/renderers/dungeon.tsx`, "Climb out") says "No monster's base stats grow". In the Underfold a floor 1 local on a full 25-floor return gains 96 HP, 20 damage, 8 accuracy and 8 armor.

## Acceptance criteria
- [ ] Log, trace, inspect and death text read naturally, alone and with templates (for example "the roused gloam rat").
- [ ] The Codex explains Roused monsters for dungeons with a `localShare` and keeps the current sentence only where it is true.
- [ ] A text test covers a Roused monster in the log and as a cause of death.
- [ ] The `surgeFloor` doc comment sits above `surgeFloor` again.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
