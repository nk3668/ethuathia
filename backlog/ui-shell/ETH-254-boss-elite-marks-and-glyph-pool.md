---
id: ETH-254
title: Boss and elite map marks and a bigger glyph pool (Greek subset)
type: feature
status: in-progress
priority: P2
milestone: M5.5
epic: ui-shell
size: M
assignee: codex
depends_on: [ETH-041, ETH-052]
created: 2026-12-10
updated: 2026-12-14
---

## Summary
The map marks bosses and elites without relying on color alone, and the bundled map font gains its Greek subset so new monsters can take Greek letters. Decision 5 of the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10).

## Why
Nate (2026-12-10) suggested color-coding bosses and allowed more characters. `CLAUDE.md` section 8 forbids color alone, and the 52 Latin letters are nearly spent (23 new monsters in the Underfold). Today `boss` only shows in the map tooltip (`src/ui/map/scene.ts`).

## Acceptance criteria
- [ ] **Boss mark:** a boss is drawn in a reserved boss red, bold, with a non-color cue (four corner brackets inside the cell); an elite gets a short underline in its own color. The exact look is written in `docs/VISUAL-DESIGN.md` (and colorblind-checked), the tooltip and Codex say what the mark means, and a boss can share its family's letter.
- [ ] **Glyph pool:** add JetBrains Mono's Greek subset (Cyrillic deferred) to `src/ui/fonts.css` (weights 400 and 700, unicode-range from `@fontsource/jetbrains-mono`, bundled, no network), update the build's font and license handling, and update `docs/VISUAL-DESIGN.md` "Map and log". No emoji (double-width, OS-dependent, not bundled).
- [ ] Confirm the font covers each glyph the page chooses (`Σ ξ Ψ Ω Φ Π Δ Λ`) and `μ` for Pollen-mites. Draw `≈` as two waves with a matching offline icon. A test or check keeps glyphs unique among regular monsters and distinct from map and terrain glyphs.
- [ ] UI check in `npm run dev`: no console errors, the map still fits, `npm run check` passes.

## Approved spec (Nate, 2026-12-14)
- Give bosses bold crimson (`#ff626e`) letters with four corner brackets, taking precedence over the elite underline. Keep regular and elite colors, and keep rank marks on sleeping `z` glyphs. Use the boss flag and authoritative elite classification on visible actors only. No changes to simulation decisions, targeting, fog, other overlays or saves.
- Load both bundled Greek weights before refreshing the atlas. Reserve Σ ξ Ψ Ω Φ Π Δ Λ for the approved monsters and μ for Pollen-mites. Only sleeping creatures use z. Deep water uses ≈ with custom canvas waves and an offline icon. ETH-249 owns terrain semantics.
- Cover collisions, font coverage, rank precedence, sleepers, visibility and overlays. Inspect 72, 100 and 112 columns on desktop and tablet, including grayscale and common color-vision deficiencies. Check production fonts, licenses and offline operation.

## Notes
- Must land before the strata that use the new glyphs and boss marks (ETH-137 to ETH-140, ETH-251 to ETH-253); it is the wave 1 fill-in.
- The visible snapshot may expose elite rank for rendering. This projection does not change simulation state or saves.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Nate approved the spec. Codex started M5.5 Wave 1 ETH-254 after ETH-232 ([PR #257](https://github.com/nk3668/ethuathia/pull/257)), with Claude on ETH-230. Target `m55-wave-1` at `38ceab7`, branch `m55-eth-254`, worktree `.claude/worktrees/m55-eth-254`.
