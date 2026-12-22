---
id: ETH-288
title: "Preserve unique proper names and template prefixes in chronicle moments, Retort, nameOf, and throwOrderRedirected"
type: bug
status: done
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-041, ETH-109, ETH-130, ETH-246]
created: 2026-12-13
updated: 2026-12-22
---

## Summary
Respect def.unique, templates, and EventNames across rareMet, nearDeath, fellBy, pushedBack, AI nameOf, and throwOrderRedirected.

## Why
Several log, chronicle, and AI-trace formatters bypass `shownName` / `names`: `rareMet` (`"the ethan"`), `nearDeath` (`"by the foreman dunmarrow"` / `"by the the vigil-keeper"` without elite templates), `adventurerFell` (`"slain by a foreman dunmarrow"`), `EFFECT_PUSH_BACK` (`"The foreman dunmarrow"` on `Retort`), AI `nameOf` (`"the ethan"`), and `throwOrderRedirected` when the killed target was already reaped from `state.entities`.

## Acceptance criteria
- [x] Treat `MONSTERS.get(def).unique === true` as a proper name in `who()` (`src/ui/shell/logText/combat.ts`), `fellBy()` (`src/ui/shell/logText/run.ts`), and `nameOf()` (`src/sim/ai/navigate.ts`).
- [x] Pass `...namesOf(target)` on `pushedBack` (`src/sim/abilities/pushBack.ts`), include template ids in `COMBAT_CHRONICLE.attacked` for `nearDeath`, and store `targetShown` for `throwOrderRedirected` (`src/sim/ai/throwOrder.ts`).

## Notes
Source: PR #220 (`ETH-109`, `ETH-041`, `ETH-130`, `S8-06`) and PR #231 (`ETH-246`, `S9-07`).
- Files: `src/ui/shell/logText/combat.ts:55-61, 336-341, 384-399`, `src/sim/abilities/pushBack.ts:42`, `src/sim/combat/index.ts:239, 454`, `src/ui/shell/logText/run.ts:215-222`, `src/sim/ai/navigate.ts:212-218`, `src/sim/ai/throwOrder.ts:65, 113-116`, `src/ui/shell/logText/core.ts:92-100`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-22: Moved from `later` to M5.6 Wave 9 (Nate), built in the ETH-369 PR.
- 2026-12-22: Built with ETH-369. For `nearDeath`, the entry takes the attacker's shown name from the event instead of template ids in `ids`; `throwOrderRedirected` uses the optional `targetShown` saved on the order. A unique that has left the run is also marked proper in a status death's inflicter (`striker` in `combat/death.ts`).
- 2026-12-22: Done in PR [#338](https://github.com/nk3668/ethuathia/pull/338) into `m56-wave-9`.
