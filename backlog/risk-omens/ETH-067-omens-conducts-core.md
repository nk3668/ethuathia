---
id: ETH-067
title: More starter Omens - Gloom, Thriving Dark, Dry Wells and Short Leash
type: feature
status: done
priority: P2
milestone: M6
epic: risk-omens
size: M
depends_on: [ETH-023, ETH-044, ETH-064, ETH-072, ETH-114, ETH-115, ETH-052, ETH-185]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
The next Omens on top of the M2.2 Omen system (ETH-185).

## Why
See `CLAUDE.md` §6 (Omens) and principle 3 (Risk is a choice).

## Acceptance criteria
- [x] Built on ETH-185’s Omen defs, ranks, multiplier and Prepare panel (no second system)
- [x] Gloom, Thriving Dark, Dry Wells and Short Leash work as specified at every rank, each tested
- [x] Gloom and Dry Wells unlock from town nodes; Thriving Dark and Short Leash from winning a run with Omens worth +30% or more, and Prepare says how to earn them
- [x] Short Leash warns, sends hunters and restarts its clock per floor visit; it never retreats the run, and its state saves, loads and migrates
- [x] Codex, tooltip and log text for each Omen

## Spec (approved by Nate, 2026-12-25)

**Outline**
- **Adds:** Gloom, Thriving Dark, Dry Wells and Short Leash on the existing Omen system, plus a "win at a high Omen level" unlock.
- **Player sees:** four new lines in the Omens panel, two new town nodes, two Omens earned by winning, and a floor timer under Short Leash.
- **Out of scope:** Ravenous (ETH-053), constant respawns (ETH-129), conducts (ETH-429). **Elite Spawns is dropped**, because Stalker's Ledger already does it.
- **Decided by Nate:** hunters come when time runs out; two Omens from nodes and two from winning.

| Omen | Rank 1 | Rank 2 | Rank 3 | Reward | Unlock |
|---|---|---|---|---|---|
| Gloom | Party sight −1 | −2 | −3 (of 8) | +10 / 20 / 30% | Library row 3, 600 Renown |
| Thriving Dark | Monsters heal 4% of max HP (at least 1) every 6 turns | every 4 | every 3 | +10 / 20 / 30% | Win with Omens worth +30% or more |
| Dry Wells | At most 1 fountain a floor | none | (two ranks only) | +5 / 10% | Guild Hall row 1, 300 Renown |
| Short Leash | 500 turns a floor, then hunters every 100 | 400, every 80 | 300, every 60 | +10 / 20 / 30% | Win with Omens worth +30% or more |

**Rules**
- **Gloom** affects the party only, so monsters can see it first.
- **Thriving Dark** covers every monster, mini-bosses included. A burning monster doesn't heal, which gives the player an answer.
- **Dry Wells** pays little because it costs little: floors have 0 to 2 fountains.
- **Short Leash**
  - Limits scale with floor size, as the existing floor turn cap does. A floor usually takes about 300 turns.
  - The clock starts when the party arrives and restarts on each visit, the climb home included.
  - The log warns 50 turns before. The top bar shows the time left, in words and numbers.
  - Each hunting pack fits the floor's own monsters and Danger, arrives out of sight and away from the stairs, and tracks the party.
  - Hunters carry nothing and give no XP, so waiting for them never pays.
  - The AI treats the limit as its floor cap and heads down once time is up. It never retreats the run.

**Code**
- `src/content/townOmens.ts` (defs), `src/sim/stats/omenEffects.ts` (rank tables). Gloom is a plain `sight` bundle with `party` scope.
- Dry Wells: `capFountains` in `planFloor` takes the lower of the config and the Omen.
- Thriving Dark: the monster turn hook in `src/sim/combat/index.ts`; no RNG draw.
- Short Leash: new `src/sim/floors/shortLeash.ts`, a per-floor clock in the floors state (`STATE_VERSION` 67 → 68 with a migration), patrol placement reused from `encounterSurge.ts` and `encounterPatrols.ts` on its own RNG stream, and `floorTurnCap` in `floors/rules.ts`.
- Unlock: new `winWithOmens` milestone in `src/content/milestones.ts`, optional `unlock` on `OmenDef`, and `milestoneTargets`, `milestoneProgress`, `availableOmens` and `tools/content-reachability.ts` updated. Unlocks are stored by id, so no save version bump. Prepare shows the two locked Omens with how to earn them.

**Tests:** each Omen at each rank; burning stops healing; fountain caps; the leash clock, warning, packs and reset; saving and loading mid-countdown; migrating a version 67 save; the milestone at +29%, +30%, and on a retreat or wipe.

## Log
- 2026-11-17: Created as part of the backlog fan-out plan.
- 2026-11-18: Cursed modifiers taken mid-run (ETH-105) build on Omens.
- 2026-11-19: Added ETH-114 (objective engine), ETH-115 (run-wide modifiers) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M4 to M6 in the backlog reorganization by theme.
- 2026-11-24: Took over the Elite Spawns Omen criterion from ETH-052 and added it to depends_on.
- 2026-11-24: Town trees v4 (Nate): the Omen system itself moved forward to M2.2 (ETH-185) and its first Omens to ETH-186. This item keeps the remaining starter Omens and conducts; retitled.
- 2026-12-25: M6 wave 1, beside ETH-026 (Nate approved the wave plan).
- 2026-12-25: Conducts moved to ETH-429 in M8 (Nate), to be built with deities and Favor. Retitled.
- 2026-12-25: Spec approved by Nate: hunters come when a Short Leash floor runs out of time; two Omens unlock from nodes and two from winning; Elite Spawns is dropped (Stalker’s Ledger covers it). Started in M6 wave 1, branch `eth-067` from `m6-wave-1`. Peer review: High.
- 2026-12-25: Built on `eth-067` (d26c13b2, 478abf5e, 541a7370). `STATE_VERSION` 67 to 68. An independent review reproduced one important bug, now fixed: hunter kills counted as progress, so a stuck party that kept beating packs never left a floor. Also fixed: the clock when a bonus section opens mid-visit; hunters leave no corpse; tests that could not fail.
- 2026-12-25: Kept as built: a hunter's brood is a hunter too; hunters that survive a floor are met again on the climb home; at rank 3 the time limit can take the party down before it finds a mid-dungeon contract's item (the Omen's text says so); wins from before this item do not unlock the two earned Omens.
- 2026-12-25: Checks: full suite on 478abf5e 5,777 passed; typecheck and lint clean. The builder's T0 (20 seeds, both dungeons, `STATE_VERSION` held at 67) was identical. For the balance pass (20 solo seeds, first build): 35% wins with no Omen, 50% with Gloom 3 and 60% with Dry Wells 2, too few to conclude from.
- 2026-12-25: Peer review happens once, on the wave PR to `main` (Nate). The browser check is done on the combined wave branch before that PR.
