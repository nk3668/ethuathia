---
id: ETH-164
title: Saved tactics loadouts for the party and each adventurer, ready for talent builds
type: feature
status: done
priority: P1
milestone: M3
epic: behavior-rules
size: S
depends_on: [ETH-162, ETH-196, ETH-071]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-03
---

## Summary
The player saves named loadouts and applies them on the Prepare screen or the tactics panel. A loadout holds the party's stance and formation and each adventurer's role, range, focus and habits. Its format leaves room for each adventurer's talent build, which arrives in M4 (ETH-088).

## Why
"Saved loadouts could be nice. Incorporate the class talent trees as well" (Nate, 2026-11-25). See `CLAUDE.md` §5.2 and §4 (Builds).

## Acceptance criteria
- [x] The player can save, rename, apply and delete loadouts. They are saved with the profile (save migration).
- [x] There are two scopes:
  - **party loadouts** hold stance, formation and one build per slot
  - **adventurer builds** hold role, range, focus and habits
  
  A party loadout can point at adventurer builds or embed them.
- [x] Applying a loadout skips options that are now locked or over the habit-slot limit, and says which ones.
- [x] The adventurer-build record has a `talents` field, empty until ETH-088 fills it. ETH-088's named talent builds save into these records rather than a separate list.
- [x] A few shipped loadouts, e.g. "Careful", "Delver" and "Plunderer", use only starter options.
- [x] Tooltips and Codex text. `npm run check` passes.

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-11-25: Rewritten for the tactics design: rule presets become saved tactics loadouts, with room for M4 talent builds.
- 2026-11-25: Also depends on ETH-071: loadouts hold the party stance.
- 2026-12-03: Implemented saved party loadouts and adventurer builds (`src/content/loadouts.ts`, `src/meta/slices/loadouts.ts`, `src/meta/loadouts.ts`, `src/ui/tactics/PartyLoadoutBar.tsx`, `src/ui/tactics/BuildBar.tsx`, `src/ui/codex/renderers/loadout.tsx`), with 3 starter-only shipped loadouts (`Careful`, `Delver`, `Plunderer`), `talents: {}` placeholder on adventurer builds for ETH-088, `ref`/`inline` party slots with inline fallback when a linked build is deleted, locked/over-slot skip reporting, tooltips, Codex section, and Prepare `PartyPanel` stance/formation preservation fix.
- 2026-12-03: Verified: `npm run validate:content` (0 problems), `npm run lint` (0 errors), `npm run typecheck`, `npm test` (157 files / 1915 tests passed), `npm run build`, Vite dev server HTTP 200 probe, and `npm run sim -- --seeds 20 --compare origin/main` (20/20 state hashes identical). Set status to `pending-review`.
- 2026-12-03: Reviewed by Claude: `npm run check` passed (157 files), and T0 identity (`--seeds 20 --compare origin/main`) showed all 20 state hashes the same. Merged in PR #151. Status done. The spec in PR #150 was written in parallel and was closed as superseded. Follow-up for Nate: the shipped *Delver* and *Plunderer* use the Steady stance, because the Delve and Plunder stances are Library unlocks, so their names promise more than they do. Rename them, or let them use the locked stances with a padlock.
- 2026-12-03: Follow-up (Nate): renamed the starter loadouts *Delver* → *Bold* (`loadout.bold`) and *Plunderer* → *Greedy* (`loadout.greedy`), with descriptions that no longer promise a stance, and added a test that no shipped loadout is named after a stance it doesn't use. The ids aren't stored in saves, so no migration is needed. UI and content text only, so no harness run.
