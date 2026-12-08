---
id: ETH-223
title: "In-run combat feel & awareness: canvas VFX, foes & zones strip, chronicle toast, party vitals/stats, and off-screen pips"
type: feature
status: ready
priority: P2
milestone: M4
epic: ui-shell
size: M
depends_on: [ETH-206, ETH-222]
assignee: antigravity
created: 2026-12-07
updated: 2026-12-07
---

## Summary
Second half of the M4 UI-only in-run engagement split (Nate, 2026-12-07, Option A; follows `ETH-222`): five visual combat-feel and spatial-awareness additions over existing `Snapshot` and `SimEvent` data (zero sim rule or `STATE_VERSION` changes):
1. **Floating combat text & ranged/spell canvas VFX** (sibling overlay `<canvas>` in `MapCanvas` + Options toggle).
2. **Collapsible "Foes in Sight" + Active Ground Zones strip** (`MapArea` bottom-left).
3. **Non-blocking Chronicle Highlight Toast** (`MapArea` top-center).
4. **Party card combat readouts** (`PartyColumn` / `PartyStats`): Ward/Shield HP bar overlay (`+N ⛨`), `< 25% HP` Low-HP danger cue, and compact Combat Stats row (`DMG · ACC · EVA · ARM` with full stat-source tooltips).
5. **Off-screen directional edge pips** (`MapCanvas` overlay in `Follow` mode).

## Why
Watching idle runs at `1×`–`8×` or playing possessed becomes dramatically clearer when hits, heals, shields, ranged shots, active ground zones, low-HP emergencies, notable chronicle moments, and off-screen allies/stairs are visible directly on the map and party cards instead of buried in tooltips or scrolling past in the log.

## Spec (approved by Nate, 2026-12-07)
- **Canvas VFX overlay (`MapCanvas` + `OptionsPanel`):**
  - Sibling pointer-events-none `<canvas aria-hidden="true">` synced to `MapCanvas` size/DPR, projecting coordinates via `renderer.tileRect(pos)` so `MapRenderer`'s dirty-tile redraw stays untouched.
  - Monospace floating callouts (`-12`, `+8`, `⛨ -6`, `⛨ SHATTER`, `MISS`, `RESIST`, `+Stunned`, `★ LV N`), dotted ranged/spell rays on ranged `attacked`/`thrown`/`abilityUsed`, and expanding tile/AoE outlines on `zoneCreated` / AoE casts.
  - Suppressed under `prefers-reduced-motion: reduce`, auto-suppressed at `Max` speed, capped & vertically staggered, with a persisted "Combat callouts on map" toggle in `OptionsPanel`.
- **"Foes in Sight" + Active Ground Zones strip (`MapArea` bottom-left):**
  - Collapsible strip (defaults collapsed at `< 1000px`) showing up to 6 visible hostiles with glyph, `Bar` HP, up to 2 status badges, hover map-highlight + Codex `ExplainCard` tooltip, and click to focus (or snap ETH-206 targeting cursor).
  - Compact Active Ground Zones row (`snapshot.domains.combat.zones`) showing zone name + turns left with hover tile highlight.
- **Chronicle Highlight Toast (`MapArea` top-center):**
  - Slim 1-line clickable toast triggered by new `simStore.chronicle` entries; clicking centers the map (`focusMap`); hidden while `TargetingHud` is active; respects `prefers-reduced-motion`.
- **Party Card Combat Readouts (`PartyColumn` / `PartyStats`):**
  - Ward/Shield absorb amount shown alongside HP (`41/58 +16 ⛨`) and distinct HP bar fill segment.
  - `< 25% HP` danger cue: `⚠ Low HP` badge + dashed `--danger` card border.
  - Compact mono combat stats row (`DMG · ACC · EVA · ARM`) with full stat-source breakdown tooltips from `snapshot.domains.stats.members[id].stats`.
- **Off-screen Directional Edge Pips (`MapCanvas` overlay):**
  - In `Follow` camera mode, subtle edge arrows indicating off-screen party members, remembered stairs (`<`, `>`), and spotted contract relics.

## Acceptance criteria
- [ ] **Canvas VFX (`MapCanvas` + `OptionsPanel`):** floating combat callouts, ranged/spell rays, and AoE/zone pulses on a sibling overlay canvas; disabled under `prefers-reduced-motion` and `Max` speed, toggleable in Options
- [ ] **"Foes in Sight" & Active Zones strip (`MapArea`):** collapsible list of visible hostiles (HP, statuses, hover explain, click focus/target) and active ground zones with remaining turns
- [ ] **Chronicle Highlight Toast (`MapArea`):** brief clickable 1-line toast on new chronicle moments, hidden during targeting
- [ ] **Party card combat readouts (`PartyColumn` / `PartyStats`):** Ward/Shield HP overlay, `< 25% HP` `⚠ Low HP` danger cue, and compact `DMG · ACC · EVA · ARM` row with stat-source tooltips
- [ ] **Off-screen directional edge pips (`MapCanvas`):** edge arrows in `Follow` mode for off-screen allies, remembered stairs, and spotted contract items
- [ ] Respects `prefers-reduced-motion`, never relies on color alone, works at tablet width (`< 1000px`), keeps `src/sim/` untouched, and passes `npm run check`, `npm run build`, and `npm run dev` console check

## Notes
- UI-only: reads existing `Snapshot` and `SimEvent` fields with zero sim or `STATE_VERSION` changes.

## Log
- 2026-12-07: Created from approved Option A split of `ETH-222` (M4, UI-only, `ready`).
