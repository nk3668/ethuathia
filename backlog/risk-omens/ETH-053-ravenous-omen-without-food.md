---
id: ETH-053
title: Redefine the Ravenous Omen for food buffs (no hunger)
type: chore
status: in-progress
priority: P3
milestone: M6
epic: risk-omens
size: S
depends_on: [ETH-054, ETH-067]
created: 2026-11-17
updated: 2026-12-26
---

## Summary
The Ravenous Omen ("food drains faster") assumed a hunger meter. There is no hunger: food only grants short-term buffs (ETH-054). Redefine Ravenous to work with food buffs.

## Why
Keeps the Omen list consistent with the systems we build. See `CLAUDE.md` §6 (Omens).

## Acceptance criteria
- [ ] Ravenous is redefined in `docs/GAME-DESIGN.md` §6 and its Omen def so that it uses food, with Codex and tooltip text
- [ ] Each rank’s effect is a tunable value and matches the spec’s table, and ranks pay +5% and +10%
- [ ] The AI values food by what it does in this run and doesn’t renew a shortened meal early
- [ ] Meal tooltips in a run show the reduced numbers and name Ravenous
- [ ] A Guild Hall Tier I node unlocks it
- [ ] A run without the Omen is unchanged

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** the *Ravenous* Omen: food lasts and heals less, for a bigger reward multiplier.
- **Player sees:** the Omen on Prepare, the Guild Hall node that sells it, and meal tooltips with the reduced numbers during a run.
- **Out of scope:** hunger of any kind, fewer meals on the floors, balance.

**Effect**

| | Normal | Rank 1 (+5%) | Rank 2 (+10%) |
|---|---|---|---|
| Buff meals | 60 turns | 30 | 15 |
| Field ration | 10 HP over 10 turns | 5 | 3 |
| Honey cake | 2 HP × 8 turns | 2 × 4 | 1 × 2 |
| Trail biscuit | 2 HP | 1 | 1 |
| Hunter's feast | +2 damage, +1 armor | same, 30 turns | +1 damage, +1 armor, 15 turns |

- Food stays optional: no hunger, no penalty for not eating.
- It affects food only, not potions, fountains, class heals or other Regenerating sources.
- The rewards match Dry Wells, the other Omen that removes optional help. All numbers are placeholders until a balance pass.

**Unlock**
Guild Hall Tier I node **Ravenous**: row 2, column 4 (free), 300 Renown, no prerequisite, same shape as the *Dry Wells* node.

**Implementation**
- `src/content/townOmens.ts`: `OMEN_RAVENOUS` with rank flags. `src/sim/stats/omenEffects.ts`: `RAVENOUS_RANKS = [{ scale: 0.5 }, { scale: 0.25, maxPotency: 1 }]` and `ravenousEffect`.
- `src/sim/items/foodState.ts`: one helper returns a meal's effects as this run applies them. Every reader uses it:
  - the `use` action in `items/actions.ts`, where the existing `potency` already scales turns and heals
  - the AI's meal valuation (`foodWorth`, `foodAddsNothing`, and the healing amount in `ai/abilities.ts`)
- **Trap to avoid:** the AI renews food when about 5 turns remain (`RATION_REFRESH_TURNS`, `FOOD_REFRESH_TURNS`, also read in `ai/tacticActions.ts`). With shortened food it would eat again almost at once and waste the pack. Scale these limits by the same factor.
- In-run item tooltips show the reduced numbers and name Ravenous as the cause. The log's turn count is already the real one.

**Tests**
- each food at each rank; blessed and cursed food; non-food untouched
- the AI doesn't eat a second ration early
- reward values, node unlock, and tooltip text against the rank table

## Notes
- Food must never become required, so Ravenous should make runs harder without adding a starvation risk.
- Hook point (ETH-054): every meal goes through the one `use` path with `applyStatus` effects, so the Omen can scale food turns and potency there. `docs/ARCHITECTURE.md` notes the seam; no hook was built yet.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: The player ruled out hunger and starvation; food gives short-term buffs only. Retitled from "Decide the fate of the Ravenous Omen without food".
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-24: Moved from M4 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 4, beside ETH-031 (Nate approved the wave plan).
- 2026-12-26: Nate approved the spec: all food is affected, rations included, in 2 ranks for +5% and +10%.
- 2026-12-26: Started in M6 wave 4 on branch `eth-053`, worktree `.claude/worktrees/eth-053`, into `m6-wave-4`.
