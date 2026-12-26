---
id: ETH-053
title: Redefine the Ravenous Omen for food buffs (no hunger)
type: chore
status: done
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
- [x] Ravenous is redefined in `docs/GAME-DESIGN.md` §6 and its Omen def so that it uses food, with Codex and tooltip text
- [x] Each rank’s effect is a tunable value and matches the spec’s table, and ranks pay +5% and +10%
- [x] The AI values food by what it does in this run and doesn’t renew a shortened meal early
- [x] Meal tooltips in a run show the reduced numbers and name Ravenous
- [x] A Guild Hall Tier I node unlocks it
- [x] A run without the Omen is unchanged

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** the *Ravenous* Omen: food lasts and heals less, for a bigger reward multiplier.
- **Player sees:** the Omen on Prepare, the Guild Hall node that sells it, and meal tooltips with the reduced numbers during a run.
- **Out of scope:** hunger of any kind, fewer meals on the floors, balance.

**Effect**

| | Normal | Rank 1 (+5%) | Rank 2 (+10%) |
|---|---|---|---|
| Buff meals | 60 turns | 30 | 15 |
| Field ration | 1 HP a turn × 10 turns | 1 × 5 | 1 × 3 |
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

**Settled during the build**
- The Long Muster asks 45% of the Guild Hall’s Tier I instead of half, so it is still offered after 6 nodes (Nate).
- Under the Omen no meal is renewed while half its length or more is still to run; a 2-turn honey cake would otherwise be eaten every turn.
- Regenerating heals one turn less than its length, with or without the Omen (ETH-434), so the table gives turns and not HP totals.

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
- 2026-12-26: Built (0f535193). Independent agent review found no blocker; honey cake renewal, two texts, a test and the Long Muster share fixed in 823268f5. Full suite 6144 of 6144; T0 the same in both dungeons (20 seeds); smoke figures in the PR.
- 2026-12-26: The Chained Folio’s 30% share also counts the new node, so some saves need one node more; left as it is.
- 2026-12-26: Done, PR #431 into `m6-wave-4`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Codex review of #433: the meal tooltip line read badly for a trail biscuit; reworded in cb8e52a2.
- 2026-12-26: Merged `main` (#434) into the wave: full suite 6257 of 6257. Nate waived the re-review of the Codex fixes and approved the merge of #433.
