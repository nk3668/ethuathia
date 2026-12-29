# Ethuathia (working title)

An idle dungeon crawler inspired by Roguathia (seiyria/Roguathia, archived 2020).
A party of adventurers explores a procedurally generated dungeon on its own. The
player shapes how they play, what they bring and how dangerous the dungeon is, and
builds up a town and a roster of adventurers between runs.

> **Status:** see [`backlog/INDEX.md`](backlog/INDEX.md) for the current milestone and items.
>
> **Hard constraint: offline only.** Single-player, runs entirely on the player's
> machine. No server, accounts, telemetry, leaderboards, analytics or network calls of any
> kind, and no CDN-hosted assets: every dependency, font and piece of art is bundled. If a
> feature seems to need the network, stop and ask the user.

## Where things are

| Read | For |
|---|---|
| [`docs/GAME-DESIGN.md`](docs/GAME-DESIGN.md) | The full game design (§1–8) and roadmap (§10) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Technical design: layers, shared building blocks, sim API, AI engine |
| [`docs/VISUAL-DESIGN.md`](docs/VISUAL-DESIGN.md) | The look: tokens, fonts, map glyphs, screen mock-ups |
| [`docs/DIFFICULTY_PHILOSOPHY.md`](docs/DIFFICULTY_PHILOSOPHY.md) | Difficulty, balancing, danger scaling, when to run the sim harness |
| [`docs/design/`](docs/design/README.md) | Design pages Nate has reviewed (town trees, classes, foes) |
| [`backlog/README.md`](backlog/README.md) | Work item conventions and PR gates |

Read the relevant doc before starting an item, and update it in the same change when a
decision in it changes.

**Section numbers are shared.** Code comments and docs cite `CLAUDE.md §N`. Sections 1–8 and
10 now live under the same numbers in `docs/GAME-DESIGN.md`; §9 and §11 are below. Don't
renumber either file.

---

## 1–8. Game design essentials

A summary of the rules that are easy to break by accident. The full text is in
[`docs/GAME-DESIGN.md`](docs/GAME-DESIGN.md), which wins if the two differ.

- **Principles (§1):** the player's choices matter more than watching; every number has a tooltip, every AI action can be explained and every death has a clear cause; risk is always opt-in and paid for; adventurers have names and histories.
- **Runs (§2):** when a run ends the game waits for the player; auto-restart is off by default. Town upgrades mostly apply from the next run. Tactics can be swapped mid-run.
- **Currency (§3):** Renown, Trophies, Favor and Chart Fragments. A run's earnings are at risk until it ends: a victory or retreat banks everything, a wipe loses 25%. Banked currency is never at risk. Gold and gear don't carry over, with a few listed exceptions.
- **Upgrades (§4):** trees branch, and a numeric upgrade shares its tier with a capability. Respecs are free between runs, never during one. Adventurer levels reset each run; class Mastery and talent builds last.
- **Tactics (§5.2):** players pick named options and never write if-then logic. Only the player changes tactics. Options name ability tags, never a specific class, spell or item, and any combination across axes is valid.
- **Baseline AI (§5.3):** competent with no tactics chosen, and never wanders. There is no hunger or starvation.
- **Danger (§6):** all opt-in risk goes through an Omen and the one reward multiplier; a tree node never adds danger by itself. Victory needs every selected contract complete *and* the party back out. Bounties never end a run.
- **Lineage (§7):** the dead leave the roster for the graveyard; survivors return.
- **UI (§8):** tooltips on every number and icon, respect `prefers-reduced-motion`, never use color alone to convey meaning.

---

## 9. Tech and architecture

**Stack:** strict TypeScript, React with Zustand stores and CSS Modules, Vite, Vitest; the map renders to `<canvas>`. Packaged as a desktop app with Tauri.

### Commands
| Command | Does |
|---|---|
| `npm run dev` | Dev server, in a local browser tab |
| `npm run check` | Type-check, lint and test. **Run it before calling an item done** |
| `npm test` / `npm run lint` / `npm run typecheck` | Each part of `check` |
| `npm run build` | Production web build |
| `npm run sim -- --seeds N` | Balance harness: headless seeded runs with a report |

- **Balance harness:** `docs/DIFFICULTY_PHILOSOPHY.md` §9 sets which changes need it and how many seeds (T0 identity 20, T1 direction 50, T2 gate 100, T3 acceptance 200). UI-only, docs and test-only changes skip it. Work items run only the T0 identity check (new content unowned or switched off) and a short smoke run with it on. T1–T3 wait for the milestone's balance capstone.
- **Rust builds are ad hoc.** `npm run check` doesn't build the Tauri shell. Run `cargo test --manifest-path src-tauri/Cargo.toml` only when a change touches `src-tauri/`, with `CARGO_TARGET_DIR` set to a scratch folder, and delete that folder afterwards (about 3 GB). Build installers (`npm run tauri build`) only when asked.

### Layout
```
src/
  core/       seeded RNG, Grid, Registry, ids, number formatting (no dependencies)
  content/    data definitions (classes, races, monsters, items, omens, deities, upgrades)
  sim/        core loop, entities, combat, FOV, pathing, AI (rules + baseline), dungeon gen
  meta/       currencies, town/upgrade trees, roster/lineage, save/load, offline progress
  platform/   storage and window adapters (Tauri, browser, in-memory for tests)
  ui/         React components, canvas map renderer, input
tools/        balance harness, content validation
test/
```
Imports only point downward in this list: `core` imports nothing, `ui` may import everything.
`core`, `content`, `sim` and `meta` compile without DOM types.

### Code rules
- **The sim is separate from the UI.** `src/sim/` is pure TypeScript with **no DOM access**, deterministic and serializable. The UI reads snapshots and events and sends commands back; it never mutates sim state.
- **Randomness:** gameplay uses the sim's seeded RNG, never `Math.random()`.
- **Content is data:** typed definitions in `src/content/`, validated at load time.
- **Saves** are local only (app data folder through Tauri, IndexedDB in a dev browser tab) and versioned with migrations.
- **Every new mechanic** needs Codex and tooltip text and a log message.
- **Tests:** new AI behavior gets sim tests with a fixed seed and a hand-built map. Extend the contract and property guards (`docs/ARCHITECTURE.md` §11.6) when adding critical services: hidden-state AI rules, secret-bearing events, `Effect` kinds, Codex entries, `ItemPropertyKind`s or `{ min?, max? }` range configs.
- **Formatting:** prettier is not used, so never run `npx prettier --write` (it reformats whole files). Follow the style of the file you edit; ESLint is the gate. Line endings are LF.
- **File size:** keep files small and single-purpose; look hard at ~400 lines, split at ~600 unless there's a stated reason not to. Refactor only on green, in its own commit (`docs/ARCHITECTURE.md` §10.1).
- **Clean-room:** Roguathia is LGPL-3.0. Never copy its code, names, lore or text (e.g. no "Selyk"), nor NetHack's. Ideas are fine.

### Working rules
- **Design pages:** every page Nate reviews as a claude.ai artifact also lives in `docs/design/` as plain, self-contained HTML, so every agent, Claude or Gemini, can read it. Whoever publishes or republishes an artifact commits the same version there and updates `docs/design/README.md` in the same change.
- **Checks and branches:** each check has one owner, and a milestone reaches `main` once, at its end. See [Who checks what](backlog/WORKFLOW.md#who-checks-what) and [Branches](backlog/WORKFLOW.md#branches).
- **Clean up worktrees after merging.** Each holds its own `node_modules` (~160 MB). Once an item's PR is merged (or the item is approved and closed), in the same session:
  1. Check that the worktree is clean and its commits are on the remote.
  2. If its `node_modules` is a junction or symlink, delete the link first (`cmd /c rmdir <path>\node_modules`), or the removal deletes the target's files.
  3. `git worktree remove --force <path>`, then `git worktree prune`.

  Keep only the worktrees of items still in progress.

---

## 10. Roadmap

Moved to [`docs/GAME-DESIGN.md` §10](docs/GAME-DESIGN.md#10-roadmap). Each milestone from M2 on is one
theme and ends with a balance check item.

---

## 11. Backlog

Work is tracked as markdown files in `backlog/`. Read [`backlog/README.md`](backlog/README.md)
for the full conventions. For PR reviews, feedback, merging and cleanup, follow the
[shared PR workflow](backlog/PR-FINISH.md) (the `pr-finish` skill in `.agents/skills/pr-finish/`) in any harness.

- **Files:** each item is `ETH-###-slug.md` with YAML frontmatter, created from `backlog/_templates/`. Large feature areas get an epic folder containing an `_epic.md`.
- **Next item:** the highest-priority `ready` item in the current milestone whose dependencies are `done`.
- **Status updates:** when starting or finishing an item, update its `status`, its Log and `backlog/INDEX.md` in the same change. `INDEX.md` lists open items only; when a wave closes, its finished rows move to `backlog/DONE.md`. The two files together must always match the item files.
- **Side work:** bugs or tasks found along the way become new `idea` items rather than unplanned changes.
- **Never** reuse IDs, or move or delete finished item files.
