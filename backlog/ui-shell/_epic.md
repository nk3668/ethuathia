---
epic: ui-shell
title: UI shell and kit
status: active
milestones: [M0, M1, M2, M4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, later]
---

## Goal
A consistent, readable dark interface: shared tokens and components, the in-run layout, and the controls around the map.

## Scope
**In:**
- Design tokens and bundled fonts
- Kit components
- In-run layout, party cards, log
- Pause, speed and keyboard input
- Run summary and Options

**Out (later or elsewhere):**
- Map drawing (see `map-renderer`)
- Feature screens that belong to their own epics

## Design refs
- `CLAUDE.md` §8: UI
- `docs/VISUAL-DESIGN.md`
- `docs/ARCHITECTURE.md` §8

## Items
- [ ] [ETH-295 Show expected dungeon difficulty in Prepare](ETH-295-dungeon-difficulty-preview.md)
- [x] [ETH-011 Design tokens, bundled fonts and first kit primitives](ETH-011-tokens-fonts-kit.md)
- [x] [ETH-012 App shell layout: top bar, party column, map area, tabs and log](ETH-012-app-shell-layout.md)
- [x] [ETH-014 Pause, speed controls and keyboard shortcuts](ETH-014-pause-speed-controls.md)
- [x] [ETH-018 Ship only the font files the app needs](ETH-018-trim-font-bundle.md)
- [x] [ETH-020 Key to cycle the selected adventurer](ETH-020-cycle-adventurers-key.md)
- [x] [ETH-021 Tell the player when the sim stops on an error](ETH-021-show-sim-errors.md)
- [x] [ETH-047 Highlights feed and optional auto-pause](ETH-047-highlights-auto-pause.md)
- [x] [ETH-064 Prepare screen and building a run config from the profile](ETH-064-prepare-screen.md)
- [x] [ETH-066 Possess an adventurer and play them directly](ETH-066-possession.md)
- [x] [ETH-073 Collapse repeated identical AI trace lines in the log](ETH-073-collapse-repeated-trace-lines.md)
- [x] [ETH-077 Show attribute previews in the Prepare screen's class and race selects](ETH-077-prepare-attribute-previews.md)
- [x] [ETH-078 Remove the unused empty texts from SidePanel TAB_INFO](ETH-078-remove-unused-tab-empty-texts.md)
- [x] [ETH-084 Rematch button on the run summary replays the same seed](ETH-084-rematch-same-seed.md)
- [x] [ETH-090 Q and E cycle adventurers; diagonals while possessed](ETH-090-qe-cycle-keys.md)
- [x] [ETH-175 Kit button that explains why it is disabled, with a tooltip](ETH-175-disabled-button-tooltips.md)
- [x] [ETH-181 Show derived stats the way combat uses them, as whole numbers](ETH-181-whole-number-stats.md)
- [x] [ETH-183 One source for the Trophies tooltip text](ETH-183-trophies-tooltip-single-source.md)
- [x] [ETH-222 In-run HUD & telemetry: run status pill, quick stance/retreat, auto-pause popover, log filters, live run stats & tactics audit](ETH-222-in-run-engagement-hud.md)
- [x] [ETH-223 In-run combat feel & awareness: canvas VFX, foes & zones strip, chronicle toast, party vitals/stats, and off-screen pips](ETH-223-in-run-combat-feel-awareness.md)
- [x] [ETH-226 Non-blocking decision prompts at notable moments](ETH-226-non-blocking-decision-prompts.md)
- [x] [ETH-227 Next-unlock tracker on the HUD and run summary](ETH-227-next-unlock-tracker.md)
- [x] [ETH-254 Boss and elite map marks and a bigger glyph pool (Greek subset)](ETH-254-boss-elite-marks-and-glyph-pool.md)
- [x] [ETH-264 Include sleeping monsters in area effects and targeting previews](ETH-264-possessed-area-preview.md)
- [x] [ETH-270 Show damage and healing sources during runs and at run end](ETH-270-damage-breakdown.md)
- [x] [ETH-276 Keep non-possessed Throw Order targeting open and fix cross-floor At next stairs Give](ETH-276-throw-order-targeting-and-cross-floor-give.md)
- [ ] [ETH-284 Persist and render member talents and run.stash sales in RunSummary, Run History, and Trophies tooltip](ETH-284-run-summary-history-talents-and-stash.md)
- [ ] [ETH-285 Clear stale selectedNode in TalentsPanel when switching slot class in PartyPanel](ETH-285-talents-panel-stale-selection-on-class-change.md)
- [ ] [ETH-286 Fix ability VFX tags, cross-floor tookStairs VFX bleed, and ChronicleToast cap stall](ETH-286-vfx-ability-tags-stairs-bleed-and-toast-cap.md)
- [ ] [ETH-287 Attribute non-bolt monster ability kills and templated Hexspitting attacks in logs](ETH-287-monster-ability-and-hexspitting-log-attribution.md)
- [x] [ETH-288 Preserve unique proper names and template prefixes in chronicle moments, Retort, nameOf, and throwOrderRedirected](ETH-288-unique-and-template-monster-names-in-logs.md)
- [ ] [ETH-290 Fix live HUD metrics, Exit Bonus parity, log actor filters/pill, and narrow strip overlap](ETH-290-hud-metrics-exit-bonus-log-filter-and-strip-overlap.md)
- [ ] [ETH-291 Fix possessed UI status/floor-use parity, export OrderStashCommand, and clean up dead code/tooltips](ETH-291-possessed-ui-stash-command-export-and-cleanup.md)
- [ ] [ETH-340 Describe the Underfold’s varied floors in Prepare and the Codex](ETH-340-underfold-layout-preview.md)
- [x] [ETH-365 Correct the floor tooltip's climb-out text in dungeons with Roused monsters](ETH-365-topbar-roused-tooltip.md)
- [x] [ETH-367 Remove the extra window scrollbar and the unused upgrade tree styles](ETH-367-window-scrollbar-and-unused-tree-css.md)
- [x] [ETH-369 Name altered monsters in full in the remaining log lines](ETH-369-altered-monster-names-in-logs.md)
- [x] [ETH-380 Color-code the adventurers so it is easy to tell who is who](ETH-380-adventurer-colors.md)
- [x] [ETH-384 Redesign Prepare screen as a full-width Expedition Hub with tabs and sticky launch bar](ETH-384-prepare-expedition-hub.md)
- [ ] [ETH-390 Keep the foes strip behind the Codex window](ETH-390-foes-strip-over-codex.md)
- [ ] [ETH-391 Name monsters in the status lines of the log](ETH-391-monster-names-in-status-log.md)
- [x] [ETH-392 Use the adventurer colors on the Prepare screen](ETH-392-prepare-adventurer-colors.md)
- [ ] [ETH-393 Stop the Low HP mark crowding the name on party cards](ETH-393-party-card-low-hp-overlap.md)
- [ ] [ETH-394 Stop the top bar overlapping itself, narrow or at 1400 wide](ETH-394-narrow-top-bar-overlap.md)
- [x] [ETH-395 Show all four heroes at once and move the extra tabs out of the run screen](ETH-395-run-screen-layout.md)
- [x] [ETH-396 Keep routine AI reasoning out of the default log](ETH-396-quieter-log.md)
- [x] [ETH-397 Shorten Embark and show the stats heroes really start with](ETH-397-shorter-embark.md)
- [x] [ETH-398 Lead the run summary with unlocks, earnings and best moments](ETH-398-run-summary-highlights-first.md)
- [x] [ETH-399 Add a Start over button that deletes the save, with a confirm dialog](ETH-399-start-over-button.md)
- [x] [ETH-400 Keep enough visible lines in the log](ETH-400-log-keeps-visible-lines.md)
- [x] [ETH-401 Show which quiet toggle button is selected](ETH-401-ghost-toggle-pressed-style.md)
- [x] [ETH-402 Fix the backup export after a failed load and two overlapping controls](ETH-402-ui-2-follow-ups.md)
- [ ] [ETH-409 Keep the targeting banner off the target near the top of a map](ETH-409-targeting-banner-covers-target.md)
- [x] [ETH-418 Click a sign to send the party down that route](ETH-418-click-to-choose-route.md)
- [x] [ETH-419 Name monsters in status log lines instead of "#168"](ETH-419-monster-names-in-status-lines.md) (dropped; duplicate of ETH-391)
- [ ] [ETH-452 Fix focus restoration, StartOverDialog retry title and unreachable SaveOptions copy](ETH-452-recovery-and-start-over-dialog-polish.md)
