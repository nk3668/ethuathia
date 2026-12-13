---
id: ETH-289
title: "Fix Codex text for selfWouldFall tooltips, food buff potency, and Ethan / Ethan's Apology drop sources"
type: bug
status: idea
priority: P3
milestone: later
epic: codex-tooltips
size: S
depends_on: [ETH-199, ETH-054, ETH-109]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Align Codex copy with simulation behavior for selfWouldFall while Silenced/Stunned, potency-scaled food buffs, and Ethan's Apology drop rules.

## Why
Three Codex renderer inaccuracies contradict the game rules: (1) `src/ui/codex/renderers/ability.tsx:75` claims triggered abilities do nothing while Silenced or Stunned even for `selfWouldFall` abilities that work through both; (2) `src/ui/codex/renderers/item.tsx:18-19` and `status.tsx:35-36` omit `effect.potency` (`×2`) on `Honey cake` and `Hunter's feast`; and (3) `artifact.tsx:28, 47-51` says `Ethan's Apology` (`weight: 0`) is found in a guarded cache while `monster.tsx:29-33` omits Ethan's guaranteed artifact drop.

## Acceptance criteria
- [ ] Make the Codex `Fires` tooltip hint in `ability.tsx` reflect `def.trigger === 'selfWouldFall'` working while Silenced or Stunned.
- [ ] Include `effect.potency` (when `!== 1`) in `applyStatus` formatting in `item.tsx` and `status.tsx`.
- [ ] Show `monster.ethan`'s guaranteed `Ethan's Apology` drop in `monster.tsx` and `artifact.ethans_apology`'s Ethan-only drop source in `artifact.tsx`.

## Notes
Source: PR #157 (`ETH-199`, `S1-02`), PR #214 (`ETH-054`, `S7-03`), and PR #220 (`ETH-109`, `S8-07`).
- Files: `src/ui/codex/renderers/ability.tsx:17-21, 73-75`, `src/sim/abilities/triggers.ts:32-35`, `src/ui/codex/renderers/item.tsx:18-19, 177`, `src/ui/codex/renderers/status.tsx:35-36`, `src/content/foodItems.ts:86-112`, `src/ui/codex/renderers/artifact.tsx:28-51`, `src/ui/codex/renderers/monster.tsx:29-33, 82-101`, `src/content/artifacts.ts:184-204`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
