---
id: ETH-223
title: "In-run combat feel & awareness: canvas VFX, foes & zones strip, chronicle toast, party vitals/stats, and off-screen pips"
type: feature
status: done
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
  - Suppressed (rays, pulses, and floating motion) under `prefers-reduced-motion: reduce` while keeping static non-floating callouts, auto-suppressed at `Max` speed, capped & vertically staggered, with a persisted `mapVfx` ("Combat callouts on map") toggle in `OptionsPanel` (saved in `uiStore` `localStorage`).
  - Only draws callouts/pulses/rays on currently visible tiles with ray origins from actors in the visible snapshot (no fog leaks).
  - Zero-damage Ward guard (skip `attacked` callouts when `damage === 0` so Ward absorb/shatter never prints `-0`), plus talent-bonus (`✦`) and triggered-passive (`⚡`) callout accents.
- **"Foes in Sight" + Active Ground Zones strip (`MapArea` bottom-left):**
  - Collapsible strip (defaults collapsed at `< 1000px`) showing up to 6 visible hostiles with glyph, `Bar` HP, up to 2 status badges, hover map-highlight (`uiStore.mapHighlight`) + Codex `ExplainCard` tooltip, and click to focus (or snap ETH-206 targeting cursor).
  - Compact Active Ground Zones row (`snapshot.domains.combat.zones`) showing zone name + turns left with hover tile highlight.
- **Chronicle Highlight Toast (`MapArea` top stack):**
  - Slim 1-line clickable toast in a shared top stack below `RunStatusPill` (collision-free at any width) triggered by new `simStore.chronicle` entries; clicking centers the map (`focusMap`); hidden while `TargetingHud` is active; respects `prefers-reduced-motion`.
- **Party Card Combat Readouts (`PartyColumn` / `PartyStats` / `Bar`):**
  - Ward/Shield absorb amount shown alongside HP (`41/58 +16 ⛨`) and distinct striped HP bar fill segment in `Bar`.
  - `< 25% HP` (`NEAR_DEATH_FRACTION`) danger cue: `⚠ Low HP` badge + dashed `--danger` card border (plus compact `⚠` + dashed border at `< 1000px`).
  - Compact mono combat stats row (`DMG · ACC · EVA · ARM`) with full stat-source breakdown tooltips from `snapshot.domains.stats.members[id].stats`.
- **Off-screen Directional Edge Pips & Micro Bars (`MapCanvas` overlay):**
  - In `Follow` camera mode, subtle edge arrows indicating off-screen party members (with `!` when `< 25% HP`), remembered stairs (`<`, `>`, with `<` highlighted when leaving or contracts done), and spotted/remembered contract relics (`&`).
  - Non-animated 2px micro HP/Ward bars on wounded or warded visible map actors when cell height `>= 14px`.

## Acceptance criteria
- [x] **Canvas VFX (`MapCanvas` + `OptionsPanel`):** floating combat callouts, ranged/spell rays, and AoE/zone pulses on a sibling overlay canvas; disabled under `prefers-reduced-motion` and `Max` speed, toggleable in Options
- [x] **"Foes in Sight" & Active Zones strip (`MapArea`):** collapsible list of visible hostiles (HP, statuses, hover explain, click focus/target) and active ground zones with remaining turns
- [x] **Chronicle Highlight Toast (`MapArea`):** brief clickable 1-line toast on new chronicle moments, hidden during targeting
- [x] **Party card combat readouts (`PartyColumn` / `PartyStats`):** Ward/Shield HP overlay, `< 25% HP` `⚠ Low HP` danger cue, and compact `DMG · ACC · EVA · ARM` row with stat-source tooltips
- [x] **Off-screen directional edge pips (`MapCanvas`):** edge arrows in `Follow` mode for off-screen allies, remembered stairs, and spotted contract items
- [x] Respects `prefers-reduced-motion`, never relies on color alone, works at tablet width (`< 1000px`), keeps `src/sim/` untouched, and passes `npm run check`, `npm run build`, and `npm run dev` console check

## Notes
- UI-only: reads existing `Snapshot` and `SimEvent` fields with zero sim or `STATE_VERSION` changes.

## Log
- 2026-12-07: Created from approved Option A split of `ETH-222` (M4, UI-only, `ready`).
- 2026-12-07: Spec refined and approved by Nate (`mapVfx` in `uiStore`, top-stack toast placement, micro HP/Ward bars); started on `eth-223-in-run-combat-feel-awareness` off `eth-222-in-run-engagement-hud`.
- 2026-12-07: Implemented UI-only `ETH-223` (`src/ui/map/vfx.ts`, `src/ui/map/edgePips.ts`, `MapCanvas.tsx` sibling overlay canvas, `OptionsPanel.tsx` `mapVfx` toggle in `uiStore`, `FoesZonesStrip.tsx`, `ChronicleToast.tsx` in `MapArea` top stack, `Bar.tsx` Ward shield segment, `PartyColumn.tsx` Low-HP danger cue + Ward readout, `PartyStats.tsx` `CombatStats` row, and `test/ui/mapVfx.test.ts` + `test/ui/combatAwareness.test.tsx`). Verified `npm run check` (214 files, 2,583 tests; `tsc -b` and `eslint .` clean), `npm run build` clean, `npm run dev` startup (`VITE v8.3.8 ready in 178 ms`), and empty `src/sim/` diff against `eth-222-in-run-engagement-hud`. Moved to `pending-review`.

- 2026-12-07: Addressed PR #191 review feedback (extracted `overlayController.ts` to fix overlay rAF doubling and keep `MapCanvas.tsx` small, split `vfx.ts` into `vfxModel.ts`/`vfxExtract.ts`/`vfxDraw.ts` with visibility gating, start-of-batch ray origins, and static reduced-motion callouts, fixed `ChronicleToast` sticky `holdTimer`, `edgePips.ts` `typeUnknown` relic secrecy + palette tokens + Ward micro-bar, `FoesZonesStrip` sticky hover highlight + `useShallow`, `Bar` full-HP Ward overlay, `PartyColumn` `NEAR_DEATH_FRACTION` tooltip, and `PartyStats` `CombatStats` `useShallow`).- 2026-12-07: Review fixes verified by Claude (PR #191 re-review); marked done.
