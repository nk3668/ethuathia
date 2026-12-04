---
id: ETH-164
title: Saved tactics loadouts for the party and each adventurer, ready for talent builds
type: feature
status: ready
priority: P1
milestone: M3
epic: behavior-rules
size: S
depends_on: [ETH-162, ETH-196, ETH-071, ETH-163]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-03
---

## Summary
The player saves named loadouts and applies them on the Prepare screen or in the in-run Tactics tab. A loadout holds the party's stance and formation and each adventurer's role, range, focus and habits. Its format leaves room for each adventurer's talent build, which arrives in M4 (ETH-088).

## Why
"Saved loadouts could be nice. Incorporate the class talent trees as well" (Nate, 2026-11-25). See `CLAUDE.md` §5.2 and §4 (Builds).

## Where things live today (read before starting)
- Prepare-screen picks: `PartyChoice` in `src/meta/prepare/party.ts`. The party's `stance` / `formation` are on the choice; each slot's own picks are `RecruitPick.tactics` (`Partial<AdventurerPicks>`), used only while the slot names a class (`fillParty`).
- One filter for "can this profile play these picks": `playablePicks` and `isTacticAvailable` in `src/meta/prepare/tacticPicks.ts`, and `habitSlotsOf` in `src/meta/prepare/habits.ts`. Reuse them; don't write a second filter.
- UI: the Prepare tactics column is `src/ui/prepare/components/TacticsPanel.tsx`. The in-run Tactics tab is `src/ui/tactics/TacticsPanel.tsx`, which changes picks by sending `{ type: 'setTactics', ... }` sim commands. Both reuse `PartyPicks` and `PicksEditor`.
- Profile slices: `src/meta/slices/index.ts` (`PROFILE_SLICES`), each defined with `defineSlice` (`src/meta/slice.ts`); see `src/meta/save.ts` for versioning.

## Spec decisions (Claude, 2026-12-03; flagged to Nate)
- **Storage:** add a new profile slice `loadouts` (`src/meta/slices/loadouts.ts`, `version: 1`). An older save has no such slice, so it starts at the default and needs no envelope migration. Add a test that a save written before this item loads with no saved loadouts.
- **Records** (types in `src/meta/`, plain data only):
  - `AdventurerBuild { id, name, picks: Partial<AdventurerPicks>, talents: readonly string[] }`. `talents` is always `[]` until ETH-088 fills it, and ETH-088's named talent builds save into these records rather than a list of their own. A build holds no class: it can be applied to any slot.
  - `PartyLoadout { id, name, stance?, formation?, slots: readonly LoadoutSlot[] }`. Each slot (up to `MAX_PARTY_SIZE`) is `{ build: string }` (it points at a saved build), `{ picks, talents }` (embedded), or `null` (applying leaves that slot as it is).
  - Ids come from a counter stored in the slice (`loadout.1`, `build.1`, ...), never from `Math.random()` or the clock.
  - A pointer to a build that was deleted counts as `null` and is reported when the loadout is applied.
- **Limits:** names are trimmed, 1 to 40 characters, and need not be unique. At most 20 party loadouts and 40 builds; Save is disabled at the cap, with a tooltip saying why.
- **Applying:**
  - Every pick goes through `playablePicks` / `isTacticAvailable` and the current habit-slot count. Locked picks and habits past the slot limit are skipped, and one plain-language line lists what was skipped and why (e.g. "Skipped Reckless (needs Library: Shock Doctrine) and a second habit (only 1 habit slot)").
  - On the Prepare screen, applying writes into `PartyChoice` (stance, formation, `slots[i].tactics`). A slot that is a random recruit keeps the build anyway, and the message says it takes effect once the slot names a class.
  - In the Tactics tab during a run, applying sends `setTactics` commands: the party's stance and formation, then the builds in party order for living adventurers. The dead are skipped. It changes nothing on the Prepare screen.
  - "Save current" exists in both places: on the Prepare screen from the current choice, and in the run from the live picks in the snapshot.
- **Shipped loadouts** are content (`src/content/loadouts.ts`), validated at load time like other content (every id must be a real tactic on the right axis). They are read-only: they can be applied or copied into a saved loadout, but not renamed or deleted. Ship three: **Careful** (Cautious stance), **Delver** (Delve stance) and **Plunderer** (Plunder stance), each with sensible builds for a mixed party.
  - Starter set conflict: the original criterion asked for starter options only, but ETH-163's starter set has only Steady and Stick together, so the three named stances are Library unlocks. Resolution: a shipped loadout shows a padlock and the nodes it needs until they are owned, and can still be applied (the locked parts are skipped, as above). Also ship a fourth, **Balanced** (Steady · Stick together, starter options only), so a new player has one that works fully.
- **No sim changes.** Loadouts live in meta and UI and only feed existing choices and commands, so the run hash is unchanged. Confirm with the T0 identity check (`npm run sim -- --seeds 20 --compare origin/main` → 0 hash diffs). No smoke run is needed.

## Acceptance criteria
- [ ] The player can save, rename, apply and delete party loadouts and adventurer builds, on the Prepare screen and in the in-run Tactics tab (run: apply and save only). They persist in the `loadouts` profile slice and survive export/import.
- [ ] Each adventurer row has a "Build" control: apply a saved build or save this row as one.
- [ ] A party loadout can point at saved builds or embed them. A dangling pointer is reported, not a crash.
- [ ] Applying skips locked options and over-the-limit habits and lists them in one message; nothing invalid reaches the sim.
- [ ] `AdventurerBuild.talents` exists, is always `[]` for now, and round-trips through save/load.
- [ ] Four shipped loadouts (Balanced, Careful, Delver, Plunderer), validated as content; locked ones show the padlock and the nodes they need.
- [ ] Tooltips on every new control. Add Codex text if the Codex has a tactics topic; otherwise the tooltips are enough. No log line is needed for Prepare-screen changes. A mid-run apply logs one AI-category line (e.g. "Tactics: applied loadout Delver"), only if the existing `setTactics` path doesn't already log each change.
- [ ] Tests: slice schema and defaults, old-save load, apply filtering (locked option, habit over the limit, deleted build, random slot), shipped-loadout validation, and a UI test for save/apply on the Prepare panel.
- [ ] Files stay under ~400 lines (split `TacticsPanel` pieces into `src/ui/tactics/` if needed). `npm run check` passes; T0 identity shows 0 hash diffs.
- [ ] Workflow: its own branch `eth-164-saved-loadouts` and PR. Set status `pending-review` with the Log filled in (check results, T0 result) when the PR is opened.

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-11-25: Rewritten for the tactics design: rule presets become saved tactics loadouts, with room for M4 talent builds.
- 2026-11-25: Also depends on ETH-071: loadouts hold the party stance.
- 2026-12-03: Specced for Antigravity (Gemini) and set `ready`. Added the storage, record format, apply rules and shipped-loadout decisions, and resolved the starter-set conflict with ETH-163 (padlocked shipped loadouts plus a starter-only Balanced). Added ETH-163 to `depends_on`.
