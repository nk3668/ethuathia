---
id: ETH-450
title: Bring ARCHITECTURE, VISUAL-DESIGN, GAME-DESIGN and route-fork docs up to shipped M5.7 state
type: chore
status: done
priority: P2
milestone: M6.1
epic: none
size: S
depends_on: []
assignee: antigravity
created: 2026-12-26
updated: 2026-12-29
---

## Summary
Update `docs/ARCHITECTURE.md`, `docs/VISUAL-DESIGN.md`, `docs/GAME-DESIGN.md`, `docs/design/README.md`, and `docs/design/m57-route-forks.html` to reflect shipped M5.7 features and close post-build drift.

## Why
Several doc updates missed M5.7 changes that M6 specs rely on:
- `docs/ARCHITECTURE.md` (~L1013) omits both live Underfold forks (ETH-416) and (~L947) skips `ETH-298 64` in the `STATE_VERSION` ledger.
- `docs/VISUAL-DESIGN.md` omits `TopBar` fork scouting (ETH-417), Prepare `RoutePicker` (ETH-298), and the `routeType` Codex category / alternate strata display.
- `docs/GAME-DESIGN.md` omits fork scouting from Chart Fragments (§3), `Waymark Rubbings -> Field Gazetteer` from the Cartographer tree (§4), still lists closed contract slots under M6 (§10), and omits M5.7 follow-ups under M6.1 (§10).
- `docs/design/README.md:12` still says `"Waves 1 to 4 built"`, and `docs/design/m57-route-forks.html:152-154` retains two pre-review route-type claims that ETH-413 intentionally reworded in `src/content/routeTypes.ts`.

## Acceptance criteria
- [x] `docs/ARCHITECTURE.md`: document both live Underfold forks (ETH-416) and add `ETH-298 64` to the `STATE_VERSION` ledger.
- [x] `docs/VISUAL-DESIGN.md`: document `TopBar` fork scouting readout (ETH-417), Prepare `RoutePicker` (ETH-298), and `routeType` Codex category / alternate strata pairing (ETH-413 / ETH-298).
- [x] `docs/GAME-DESIGN.md`: add fork scouting to Chart Fragments (§3), add `Waymark Rubbings -> Field Gazetteer` to the Cartographer tree (§4), remove already-built contract slots from M6 (§10), and note M5.7 follow-ups in M6.1 (§10).
- [x] `docs/design/README.md`: update `m57-route-forks.html` status from `"Waves 1 to 4 built"` to completed/closed; update or annotate the two pre-review route-type claims in `docs/design/m57-route-forks.html:152-154` to match `src/content/routeTypes.ts`.

## Notes
Re-check line numbers against current `main` (M6 waves 1–6 also edited `ARCHITECTURE.md`, `VISUAL-DESIGN.md`, and `GAME-DESIGN.md`).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](M5.7-REVIEW.md) (PR #399, #403, #408, #411, #412, #417, #418).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Completed in PR #478 (commit `05ef222f`, Low peer-review priority, docs only). Updated `docs/ARCHITECTURE.md`, `docs/VISUAL-DESIGN.md`, `docs/GAME-DESIGN.md`, `docs/design/README.md`, and `docs/design/m57-route-forks.html` (pre-review route-type claims had shifted from L152–154 to L121–123). `git diff --check` clean, LF line endings preserved; `git grep` confirmed the three doc-reading UI tests (`tokens.test.ts`, `partyColors.test.tsx`, `rankMarks.test.ts`) do not read the edited sections, so Vitest and `npm ci` were skipped. `m57-route-forks.html` claude.ai artifact not republished (noted in `docs/design/README.md`).
