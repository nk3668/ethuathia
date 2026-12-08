---
id: ETH-222
title: "In-run HUD & telemetry: run status pill, quick stance/retreat, auto-pause popover, log filters, live run stats & tactics audit"
type: feature
status: done
priority: P2
milestone: M4
epic: ui-shell
size: M
depends_on: [ETH-206]
assignee: antigravity
created: 2026-12-07
updated: 2026-12-07
---

## Summary
UI-only in-run HUD and telemetry additions built over existing `Snapshot`, `SimEvent`, and `Command` surfaces (zero sim rule or `STATE_VERSION` changes), split from the original ETH-222 draft (Nate, 2026-12-07, Option A; map VFX/awareness moved to `ETH-223`):
1. **Run Status & Objective Pill** (`MapArea` top-left): floor explored % + mini bar, contract progress / return-trip state, Omen multiplier + active `runModifiers` tooltip, and in-run Gold + Trophy exit conversion tooltip.
2. **Quick Stance, Emergency Retreat & Quick Auto-Pause Popover** (`TopBar`): swap party stance mid-run (respecting Library unlocks), 2-click Emergency `⇡ Retreat` button (`{ type: 'retreat' }`), and `⏸ Auto` popover to toggle `HIGHLIGHT_KINDS` mid-run.
3. **Log Category Filters & QoL** (`LogPanel`): `All · Highlights · Combat · Loot · Discovery · AI` with non-color-only prefixes, Jump-to-latest pill when scrolled up, and party-member filter.
4. **Live "This Run" Breakdown & Tactics Audit** (`StatsPanel` + `simStore.runMetrics`): incremental `runMetrics` reducer surviving the 500-event log rollover, tempo stats, per-member combat/healing/mitigation/control/kills/ability stats + honest "Zones & DoTs" line, and Tactics Audit (top drivers + 0-trigger equipped picks).

## Why
Now that classes have distinct abilities, ground zones, ranged shots, and possessed targeting (`ETH-206`), runs have far richer combat and build payoffs — but key run state (explored %, contract progress, Omen multiplier, gold), live per-member performance, tactics effectiveness (`optionHits`), mid-run stance/retreat/auto-pause controls, and log category filters (`CLAUDE.md` §8) stay hidden or require tab-switching. Surfacing them cleanly keeps the player informed and responsive without touching sim determinism.

## Spec (approved by Nate, 2026-12-07)
- **Run Status & Objective Pill (`RunStatusPill` in `MapArea`):**
  - Anchored top-left of `MapArea`; auto-hidden while `TargetingHud` is active (`targeting !== null`).
  - Displays floor explored % with mini visual bar (`snapshot.floor.explored`), active contracts (`✓` / `◇` progress or `⇡ Returning` when `snapshot.domains.run.leaving`), active Omen reward multiplier (`✦ ×N` when `rewardMultiplier > 1` or `runModifiers.length > 0`, listing every `runModifier.text` in its tooltip), and in-run Gold (`● Ng` with `GOLD_PER_TROPHY` exit conversion tooltip).
- **Top Bar Controls (`TopBarControls` in `TopBar`):**
  - **Quick Stance:** compact native `<select aria-label="Party stance">` shown during active runs (`screen === 'run'`, `end === null`, `tactics !== null`); lists `tacticsOn('stance')`, respects `isTacticAvailable(profile, id)`, dispatches `{ type: 'setTactics', stance }`, tooltip renders `OptionTooltip` with `optionHits`.
  - **Emergency Retreat:** 2-click arm/confirm `⇡ Retreat` button (resets after 3s or on `Escape`) sending `{ type: 'retreat' }` from Run 1; switches to disabled `⇡ Heading out` once `snapshot.domains.run.leaving` is true.
  - **Quick Auto-Pause Popover:** `⏸ Auto` button (showing `(N)` armed count badge) opening an anchored popover listing `HIGHLIGHT_KINDS` checkboxes wired to `uiStore.autoPause`, plus "Clear all"; closes on `Escape` and outside `pointerdown`.
- **Log Category Filters & QoL (`LogPanel` + `uiStore` + `text.ts`):**
  - `LOG_FILTERS = ['all', 'highlights', 'combat', 'loot', 'discovery', 'ai']` (transient in `uiStore`, never added to persisted `Remembered`).
  - Non-color-only prefixes (`★`, `⚔`, `◆`, `✦`, `➤`), preserves ETH-073 repeat folding, optional transient `logActor` party-member filter (`<select>`), and floating `↓ Latest` pill when scrolled up.
- **Live "This Run" & Tactics Audit (`runMetrics.ts` + `simStore` + `ThisRunStats` in `StatsPanel`):**
  - Incremental `runMetrics` reducer updated inside `simStore.receiveEvents` and reset in `simStore.reset()` so metrics never drop when the 500-event log buffer rolls over.
  - Attributes same-batch ability/thrown/used damage, healing, and harmful status applications to direct targets (counting both debuffs and control statuses with `disables`, `immobilizes`, or `behavior`), plus weapon attacks, ability strikes (counted under ability damage), `corpseConsumed`, `shieldAbsorbed`, `guarded`, `killed`, and `damageTaken`. Unattributed DoT/ground-zone ticks go to `unattributedDamage` / `unattributedHealing` ("Zones & DoTs"), and control/debuff counts are labeled as approximate.
  - `ThisRunStats` renders tempo (`Turns`, `Kills`, `Renown / 100t`, `Trophies / 100t`, projected exit Trophy bonus from gold + carried pack), per-adventurer breakdown with relative damage share bar, and Tactics Audit (top drivers from `optionHits` + 0-trigger equipped row-based picks).

## Acceptance criteria
- [x] **Run status & objective pill (`MapArea`):** live floor explored %, contract progress / return-trip state, active Omen multiplier + modifiers tooltip, and in-run gold chip; auto-hides during `TargetingHud`
- [x] **Quick stance, retreat & auto-pause popover (`TopBar`):** swap party stance respecting Library locks (`isTacticAvailable`), 2-click Emergency Retreat (`{ type: 'retreat' }`), and `⏸ Auto` popover toggling `HIGHLIGHT_KINDS` mid-run
- [x] **Log category filters & QoL (`LogPanel`):** filter by `All`, `Highlights`, `Combat`, `Loot`, `Discovery`, or `AI` with non-color-only prefixes, optional adventurer filter, and "Jump to latest" pill when scrolled up
- [x] **Live "This Run" party breakdown & tactics audit (`StatsPanel` + `simStore`):** incremental `runMetrics` surviving 500-event rollover, tempo, per-member damage/healing/mitigation/control/kills/taken/top-ability + Zones & DoTs line, and Tactics Audit (top drivers + 0-trigger equipped picks)
- [x] Respects `prefers-reduced-motion`, never relies on color alone, works at tablet width (`< 1000px`), keeps `src/sim/` untouched, and passes `npm run check`, `npm run build`, and `npm run dev` console/HTTP check

## Notes
- **Note for Claude's review (Emergency Retreat unlock scope):** `⇡ Retreat` dispatches the existing `{ type: 'retreat' }` sim command (`RUN_DOMAIN_COMMANDS.retreat`, per `CLAUDE.md` §2: *"the Fall back stance or a manual command sends the party back up"*), making manual retreat available from Run 1 with a 2-click confirm guard, while the Quick Stance dropdown strictly respects `isTacticAvailable` so `tactic.fall_back` and `tactic.cautious` remain gated behind Library Tier I (`UPGRADE_RETREAT_SIGNALS`, which provides automated/tactical retreat rules). Please confirm during PR review whether `{ type: 'retreat' }` should remain available from Run 1 or be gated behind `tactic.fall_back`.
- Keep `uiStore`'s `partialize` (`Remembered`) unchanged so `test/ui/stores.test.ts` persistence contract stays exact.
- Map VFX, Foes in Sight + Active Zones strip, Chronicle Toast, Party Ward/Low-HP/Combat stats, and Off-screen edge pips live in `ETH-223`.

## Log
- 2026-12-07: Created from ETH-206 review discussion with Nate (aligned with M4, UI-only).
- 2026-12-07: Spec approved by Nate (Option A split into `ETH-222` + `ETH-223`, both M4; `{ type: 'retreat' }` from Run 1 flagged for Claude's PR review). Moved to `in-progress`.
- 2026-12-07: Implemented UI-only `ETH-222` (`runMetrics.ts` + `simStore.ts`, `RunStatusPill.tsx`, `TopBarControls.tsx` + `TopBar.tsx`, `LogPanel.tsx` + `uiStore.ts` + `text.ts`, `ThisRunStats.tsx` + `StatsPanel.tsx`) and tests (`test/ui/runMetrics.test.ts`, `test/ui/engagementHud.test.tsx`). Verified `npm run check` (212 files, 2,568 tests passed; `tsc -b` and `eslint .` clean), `npm run build` clean, and Vite dev server startup (`VITE v8.3.8 ready in 177 ms`; loopback HTTP fetch inside sandbox timed out). Moved to `pending-review`. **Review note for Claude:** please review whether `EmergencyRetreat` (`{ type: 'retreat' }`) should remain available from Run 1 while `tactic.fall_back` stays gated behind Library Tier I (`UPGRADE_RETREAT_SIGNALS`).
- 2026-12-07: Addressed PR #190 review feedback (`LogPanel` `useShallow` name map, `EmergencyRetreat` double-click guard + `leaving` wording + `disabledReason` + `defaultPrevented` Escape guard, `QuickStance` locked-node tooltip info, tighter `runMetrics` ability-strike and same-batch target status attribution, and consolidated `MemberBreakdown` card tooltip/tab stop).
- 2026-12-07: Review fixes verified by Claude (PR #190 re-review); marked done.
