---
id: ETH-384
title: Redesign Prepare screen as a full-width Expedition Hub with tabs and sticky launch bar
type: feature
status: pending-review
priority: P2
milestone: M5.6
epic: ui-shell
size: M
depends_on: []
assignee: antigravity
created: 2026-12-22
updated: 2026-12-23
---

## Summary
Redesign the pre-descent Prepare screen as a full-width Expedition Hub with camp tabs (`Embark`, `Builds`, `Town`, `Stats`, `Graveyard`, `Options`), a pinned sticky Launch Bar with live expedition summary and actionable nudges, clean TopBar camp chrome, unified hero card actions, and Run 1 progressive disclosure.

## Why
As towns, talents, loadouts, supplies, opt-ins, omens, and difficulty previews grew, the original three-column Prepare screen sharing space with the narrow in-run sidebar became imbalanced and cramped. The `Loadout & tactics` column turned into a tall stack pushing `Descend` off screen, each adventurer's setup was split across three panels, and in-run chrome (`"No run"`, speed controls, and an empty Tactics sidebar tab) leaked onto the between-runs landing screen. See `docs/VISUAL-DESIGN.md` §6.1 and `CLAUDE.md` §8.

## Acceptance criteria
- [x] Full-width Prepare hub takes the workspace between runs (no narrow SidePanel or empty Tactics placeholder beside it); in-run layout is unchanged.
- [x] TopBar hides in-run speed controls and `"No run"` during Prepare, showing currencies, camp status, and direct Codex and Help buttons.
- [x] Camp tabs (`Embark`, `Builds`, `Town`, `Stats`, `Graveyard`, `Options`) use keyboard-accessible WAI-ARIA tabs with actionable badges (unspent talent points on `Builds`; `New` or affordable upgrade count on `Town`).
- [x] `Embark` presents a balanced two-column overview (`Party` and `Where & how hard`) with Run 1 progressive disclosure (single collapsed locked-slots line, `From the town` hidden when no active run bonuses exist, and per-hero Tactics/Talents summaries with quick jump buttons to `Builds`).
- [x] `Builds` gives Tactics/Loadouts and Talent Trees a dedicated wide workspace with synced slot selection.
- [x] A pinned sticky Launch Bar stays visible across all camp tabs with a live expedition summary, clickable nudges (unspent talents / affordable town upgrades), and `Descend`.
- [x] `docs/VISUAL-DESIGN.md` §6.1 is updated and `npm run check` + `npm run build` pass cleanly.

## Notes
- Pure summary helpers live in `src/ui/prepare/hubSummary.ts`.
- Keep all CSS strictly on existing `src/ui/tokens.css` variables.
- Ensure `townReadyInfo` never leaks hidden buildings or locked milestones (uses `isBuildingShown` and `canPurchase`).

## Log
- 2026-12-22: Created and started on branch `eth-384-gemini-prepare-hub` in `.claude/worktrees/eth-384` (branched from `m56-wave-14`).
- 2026-12-22: Implemented Expedition Hub, Launch Bar, TopBar camp mode, PartyPanel quick jumps & Run 1 progressive disclosure, `VISUAL-DESIGN.md` §6.1, and tests. Verified full `npm run check` (after fixing `react-refresh` lint rule and `prepareHub.test.tsx` accessible-name assertion) and `npm run build` pass cleanly. Set to `pending-review`.
- 2026-12-22: Added follow-up UX polish: sticky side-by-side detail inspectors in Town (`UpgradeTree`) and `TalentsPanel`; shared slot-synced `Builds` tab switcher (`singleSlot`); Embark hero cards with `PARTY_HUES` slot badges, 3-column Forge Stamp grid, structured stat chips, and inline Party stance picker; collapsible `From the town` (>6 bonuses) and `Opens ...` quest badges in `ContractsPanel`; Run 1 framing, progressive `Stats`/`Graveyard` tabs, and clickable `Last run` header recap pill.
- 2026-12-22: Redesigned Town trees (Option 3) into real Building Tier bands separating Direct upgrades (grid) from Upgrade paths & choices (`NodeTree` with always-on obstacle avoidance, orthogonal elbow routing, directional arrowheads, `Choose one` frames, and hover/selection path highlighting — also enabled on `TalentsPanel`). Added 1-line effect summaries, `0/1`/`1/1` + `Unlock`/`Opt-in`/`Perk` badges on one-time nodes, `●` indicator on affordable nodes, `{owned}/{total} bought` counters, and per-building affordable count pills on Town building tabs.
- 2026-12-22: Switched Town band chains to left-to-right `HorizontalChainGraph` (depth columns with barycenter ordering and cubic Bézier arrows), replaced floating `"or"` pills with radio-style `Choose one` containers (`◉` / `○` / `⊘`), and hid redundant `"or"` pills in `NodeTree` whenever `pickOneLabel` is set.
- 2026-12-22: Added thoughtful 2–3 node prerequisite mini-trees (max depth 2) in Guild Hall Tiers I–III (`Hardy Recruits → Field Rations`, `Field Instructors → Training Grounds`, `Medic's Satchel → Seasoned Constitution & Quartermaster's Mystery Crate`, `Company Standards → Third Contract Board` / `Deep Seminars → Council of Habits`) and Library Tier II (`Skirmish Treatise → Disruption Drills & Nightwatch Notes`). Partitioned `HorizontalChainGraph` into connected-component tracks (`buildHorizontalLayout`) so independent mini-trees render cleanly without cross-tree edge clutter, with standalone `Choose one` groups aligned in a dedicated row.
- 2026-12-22: Added 7 UX improvements: collapsible locked Town tiers (`Preview ▸` / `Hide ▾`); one-click `Take quest` shortcuts on locked buildings and locked tier headers; removed duplicate Town purse inside Prepare Hub + added `Affordable only` highlight toggle and double-click quick-buy on `UpgradeTree`; post-run default to `Town` when upgrades are affordable/new + dismissible `Between runs` action banner on `Embark`; `Builds` slot-pill tactics summary and active-class Mastery progress bar; real `GraveyardPanel` wired into both Prepare Hub and `SidePanel`; and color-coded clickable difficulty chip on the Launch Bar.
- 2026-12-22: Implemented in-dungeon UX pass: single-turn **`+1` step** button across `SimHost`/`PacedRunner`/`InlineHost`/`WorkerHost`/`SpeedControls`; persisted collapsible wide **`SidePanel`** (`»` / `☰ Panels`); collapsible **`LogPanel`** 1-line ticker with inline auto-pause **`Resume`**; compact multi-hero **`PartyColumn`** cards (Hero 1 expanded by default, others compact until clicked) with `PARTY_HUES` slot badges; desktop **`PossessedStrip`** action bar centered at the bottom of the map; and **`RunSummary`** split into pinned header + KPI receipt strip, scrollable body, and sticky footer.
- 2026-12-23: Added dedicated always-visible color-coded **Status line** directly beneath vitals on every living adventurer's party card (`None` when clear), apply-time highlight flash on `statusApplied`, and potency-scaled damage/effect summaries in status tooltips (`PartyStats.tsx`, `PartyColumn.tsx`, `PartyColumn.module.css`).
- 2026-12-23: Sorted all tactic dropdowns (`TacticSelect`, `HabitPicker`, `QuickStance`, Embark `Party stance`) stably with available options first and locked/unavailable options last via `sortTacticOptions`. Improved Talent Trees discoverability: renamed the tab to `Builds & Talents` once `Training Grounds` is owned, added a locked `Class Talent Trees` callout card on `Builds` showing banked Mastery points and an `Open Guild Hall →` shortcut before unlock, and added a `Choose a class on Embark →` button on `TalentsPanel` when a slot is set to `Random`.
- 2026-12-23: Reworked Town prerequisite structure into cohesive 3-level trees per tier (keeping the horizontal UI treatment): Guild Hall Tier I (`{Second Berth, Hardy Recruits} → {Field Rations, Field Instructors} → {Contract Board | Extraction Drills, Training Grounds}`), Guild Hall Tier II (`Medic's Satchel → {Guild Chronicles | Waymark Lanterns, Seasoned Constitution} → Mystery Crate` + standalone `row6` choice), Smithy Tier I (`Fitted Straps → {Artisan | Tailored, Appraiser's Eye} → Reinforced Wagon`), and Library Tier II (`Skirmish Treatise → Disruption Drills → Nightwatch Notes`).
- 2026-12-23: Added 7 UI/interaction polish enhancements: talent node 1-line effect previews with double-click spend and right-click remove (`TalentsPanel`); inline `Active slot class` switcher inside `Builds & Talents` header (`PrepareScreen`); decorative currency icon indicators on open Town building tabs (`TownPanel`); `Clear all` button and accented active `Reward multiplier` (`OmensPanel`); `Discovered only` toggle and inline search clear button (`CodexPanel`); `Win rate %` KPI and `All | Victories | Retreats | Wipes` outcome filter bar (`StatsPanel`); and `.` (`stepOnce`, unpossessed), `\` (`toggleSidePanel`), and `L` (`toggleLog`) keyboard shortcuts with `aria-keyshortcuts` and tooltip hints (`keymap.ts`, `useKeymap.ts`, `SpeedControls`, `SidePanel`, `TopBar`, `LogPanel`).
- 2026-12-23: Added 6 new-player onboarding UI improvements: dismissible Run 1 `How a run works` 3-step strip on `Embark` (`PrepareScreen`); toggleable `Legend` glyph key popover in `MapControls` (closes on `Escape`); plain-English class descriptions and hover/focus tooltips on `BRN`/`FIN`/`WIT`/`GRT`/`HP`/`MP` chips (`attributePreview.ts`, `PartyPanel`); dismissible Run 1 `First run tips` coach strip in `MapArea`; progressive disclosure hiding `Favor` (`♨`) in `TopBar` until earned plus Run 1 `Earning Town currency` guidance in `TownPanel`; and a live next-step readiness hint (`nextStepHint` in `hubSummary.ts`) above the `RunSummary` footer actions when Town upgrades or talent points are ready.
- 2026-12-23: Removed `"Choose one"` (`exclusiveGroup`) restrictions from all 10 Town upgrade pairs across `guildHall.ts`, `smithy.ts`, and `library.ts` so every Town unlock can be bought independently. Removed `ChoiceGroupBox`, radio glyphs, and `standaloneChoices` from `treeBands.ts`, `HorizontalChainGraph.tsx`, `HorizontalChainGraph.module.css`, and `UpgradeTree.tsx`, eliminating the crossed Guild Hall Tier I edge (`Second Berth → Contract Board` now sits on its own clean 2-node track beside the 3-level `Hardy Recruits` tree).
