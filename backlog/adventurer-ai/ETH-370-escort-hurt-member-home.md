---
id: ETH-370
title: Go back for a hurt party member on the way home
type: bug
status: done
priority: P2
milestone: M5.6
epic: adventurer-ai
size: M
depends_on: [ETH-189, ETH-154]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
When the party is heading home and one member stops far away to recover, the others wait at the stairs instead of helping. They should go back, then leave together.

## Why
Found in the ETH-362 runs: Underfold `uf_ready` seed 11, floor 1. Brannoc, at 27% HP, keeps fleeing a swift mossbound trench-gulper on the way out and rests until 90% HP. The other three stand at the stairs up from about turn 18,346 to past turn 20,062, giving 23 stuck events. ETH-189 already says the party does not walk off from a resting member (`cond.ally_resting` → `act.wait_for_ally`), but on the way home `act.retreat_run` and `act.gather` rank above that rule, so it never runs. Design: `CLAUDE.md` §5.3 and §6 (The return trip).

## Acceptance criteria
- [x] While heading home, able members go back to a member who is resting because they cannot get past a foe, instead of waiting at the stairs.
- [x] Once they are together, the hurt member stops resting and everyone heads for the stairs as a group, fighting what is in the way.
- [x] The party cannot loop between escorting and resting: a failed escort falls back to guarding the member until they recover.
- [x] A lone adventurer, a party that is not heading home and an unreachable member behave as before.
- [x] The log and the party card say who is being helped and why.
- [x] Checked with the 20-seed runs for an AI change.

## Spec (Nate, 2026-12-22: "Go back and escort")
**Going back.** While the party is heading out, a living member who is not resting or fleeing, and is farther than the formation's close distance from a resting member on the same floor, walks back to them. This ranks above `act.retreat_run` and `act.gather`, and below survival, fighting and shooting. Only a rest under `cond.cycle_blocked_leaving` counts.

**Leaving together.** When every other living member on the floor who can reach the resting member is close to them, the resting member's block is lifted for an escort and they head for the stairs. The escort stays with them: nobody walks on ahead beyond the close distance while it lasts. Ordinary fighting, fleeing and healing rules still come first.

**No loops.** If the escorted member is driven back into the same rest, the escort has failed. After 2 failed escorts on a floor, the others stay beside the member and wait for the usual recovery instead.

**Limits**
- The AI never starts a retreat with this; it acts only once the party is already heading out.
- If no path to the member exists, or they are on another floor, the party gathers as today.
- Two resting members: go to the nearest. If everyone is resting, nothing changes.

**Saves.** Any new memory is optional, checked by the invariants and cleared with the flee cycle. A new baseline row shifts the row indexes that saves store, so add the previous layout to `historicalBaselines` in `src/sim/ai/engine.ts` and test a load, as ETH-322 and ETH-323 did.

**Alternatives Nate turned down:** go back and only wait for recovery; hunt the foe first.

**Checks:** hand-built map tests with a fixed seed for each criterion; 20 seeds each before and after on the Old Delve (solo, which must be identical, and a progressed party of four) and the Underfold (`uf_ready`). No tuning. Peer review: High (AI decisions, save layout).

## Log
- 2026-12-22: Filed at Nate's request from the ETH-362 traces.
- 2026-12-22: Started in M5.6 Wave 8 (with ETH-371 and ETH-363) on `eth-370-escort-hurt-member`, from `m56-wave-8`. Claude (Sonnet builder, Opus orchestrator). Nate authorized merging this wave's item PRs into the wave branch; the PR to `main` waits for Nate.
- 2026-12-22: Done in PR [#335](https://github.com/nk3668/ethuathia/pull/335) into `m56-wave-8`. New `src/sim/combat/escort.ts` and three baseline rows. Self-review found one gap (a member whose helpers all died walked on alone instead of resting), fixed with tests; no open findings. 4,064 tests, typecheck and lint pass after merging the wave branch. 20 seeds each on the Old Delve (solo, party of four) and the Underfold: alone, only Underfold seed 11 plays differently (20,162 to 18,462 turns, stuck 23 to 3, still a victory); on top of ETH-363 no run changes. Noticed, not changed: `fleeCycle.blocked` keeps the old floor's coordinates after a floor change; `act.wait_for_ally` may let two helpers swap places forever in a corridor (inferred, not reproduced). Peer review: High, recommended on the wave PR; Nate authorized merging this wave's item PRs into the wave branch.
