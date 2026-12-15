---
id: ETH-314
title: The Floodborn - three native water monsters for flooded floors
type: content
status: ready
priority: P2
milestone: M5.5
epic: bestiary
size: M
depends_on: [ETH-230, ETH-249]
created: 2026-12-14
updated: 2026-12-15
---

## Summary
A small family of swimmers that live in deep water, so flooded floors have their own creatures and the swimmer tag (ETH-249) has real monsters to test against before the Cisterns arrive. They spread across the Danger range of both flooded strata: the Drowned Cisterns (Danger 4 to 7) and the Black Fathoms (16 to 21).

## Why
Nate (2026-12-14), during the ETH-249 split: the flooded floor type should come with around three monsters that fit its theme.

## Acceptance criteria
- [ ] A new family, **the Floodborn** (working name), with three monsters. Proposed (names, stats and glyphs settle in the spec; clean-room):

  | Monster | Danger | Role | Hook |
  |---|---|---|---|
  | **Silt lamprey** | about 4 to 7 | fast skirmisher, swimmer | Latches on: its bite applies `status.bleeding`. Comes in pairs. |
  | **Reedwhip** | about 5 to 8 | controller, swimmer | Lashes from the water: its hit applies `status.hobbled`, so a party wading after it gets slower still. |
  | **Deepmaw** | about 16 to 20 | brute, swimmer | A huge jaw under the surface of the vast flooded halls; slow on land, hits very hard. |

- [ ] Existing statuses and the ability engine only: no new mechanics beyond the swimmer tag. Hint, description, Codex text and log lines for each.
- [ ] They spawn only on flooded floors: ETH-137 and ETH-252 add the family to their ecology. The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs).
- [ ] Glyphs: three more distinct glyphs. The page already needs 23 for the Underfold, so check them against ETH-254’s glyph reservations and both font weights.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; a fixed-seed sim test on a hand-built map with deep water (a swimmer crosses water at full speed and the party doesn't).

## Notes
- If a name collides with something already in the game, rename it in the spec. Check the Mistcaller's Undertow tree and the Tidewrights family (ETH-252) for overlap in theme.
- ETH-313 (Nate, Q4 B) puts the flooded floors into Underfold strata 2 and 6 now, with no water monsters. **Monsters cannot spawn on water yet:** `newMonster` in `src/sim/combat/monsters.ts` (line 130) rejects any non-Floor tile and the spawn pickers use Floor only, and `gen.flood` keeps every spawn on dry floor. Swimmers that should start in ponds need `newMonster` widened for them, or an edge-of-pond placement rule.

## Log
- 2026-12-14: Created at Nate's request during the ETH-249 split.
- 2026-12-14: Leave Σ ξ Ψ Ω Φ Π Δ Λ μ to their assigned monsters, z to sleep and ≈ to deep water (ETH-254).
- 2026-12-15: Note from ETH-313: the flooded floors are live in the Underfold; swimmers cannot spawn in water until this item widens `newMonster`.
- 2026-12-15: Replanned to M5.5 Wave 3 (waves now hold two items that build in parallel; Nate).
