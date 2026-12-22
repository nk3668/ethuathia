---
id: ETH-356
title: Make the AI see Siphon Mend as a self-heal and retune its talents
type: bug
status: done
priority: P2
milestone: M5.6
epic: characters
size: M
depends_on: [ETH-166, ETH-350]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
The Runeward's reworked Siphon Mend now targets a foe. AI checks for "a heal I can use on myself" miss it, and its talents now raise its damage as well as its healing.

## Why
- `candidatesOf` (`src/sim/abilities/candidates.ts`) drops a candidate whose `affected` list lacks the scoped entity. Siphon's list holds only the foe, while `sourcesByTag` and `bestByTag` (`src/sim/ai/abilities.ts:75`, `:155`) scope to the caster by default. A hurt Runeward with a foe in reach and Siphon ready therefore counts as having no heal ability in `habitYields` (`src/sim/combat/habitRules.ts:51`), `isWounded` (`src/sim/combat/threat.ts:101`) and self-heal tactic rows. The baseline can still cast it.
- `scaledEffect` (`src/sim/abilities/numbers.ts`) adds `effectAmountAdd` to every effect with an amount. Siphoning Lines and Thrifty Wards (`src/content/runewardTalents.ts:218`, `:159`) now add to both the damage and the heal. At Wits 12 with both maxed, damage goes from 5 to 13 (ignoring armor) and the heal from 7 to 15.
- The flat cooldown cut (3 turns per rank) was sized for the old 22-turn cooldown. From 10 turns, both talents bring it to about 3.
- Siphoning Lines still says it only "restores +2 more HP".

## Acceptance criteria
- [x] An ability whose heal lands on the caster counts as a self-heal when it has a valid foe, and not when no foe is in reach.
- [x] Fixed-seed AI tests cover a hurt Runeward with and without a foe in reach, with a habit that should yield.
- [x] Nate picks the talent numbers: heal only, or both with smaller steps, and a cooldown cut that fits a 10-turn base. The talent text matches.
- [x] Review the second use condition (any unchilled foe, even at full HP). Check in traces whether it spends the MP Runic Ward needs.

## Spec (approved by Nate, 2026-12-21)

**Decisions (Nate, 2026-12-21)**
- The Siphon talents raise the heal only. Siphoning Lines cuts 1 turn of cooldown per rank, not 3. Both maxed at Wits 12: damage 5, heal 15, cooldown 6.
- The chill-only cast needs at least 3 MP left afterwards.

**Self-heal lookup** (`src/sim/abilities/candidates.ts`, `candidatesOf`)
- When the tag is `heal` and the scope is the caster, an `enemy`-target ability also qualifies if one of its own effects is a `heal` with `to: 'self'`. All its valid foes stay as candidates, and `pickTarget` chooses as it does today.
- Everything else keeps the current scope rule: other tags, an ally or a foe as scope, and tile abilities.
- The rule reads effect data and never names an ability. `castBlocker`, reach and use-when still apply, so with no foe in reach there is no heal.
- This fixes `habitYields`, `isWounded` and the `act.use_ability` heal rows without editing them. `requestOf` already passes on the foe as the target.

**Talent numbers**
- Add an optional `amountKinds` to `AbilityModGrant` (`src/content/talents.ts`, type and schema). It limits `effectAmountAdd` to the named effect kinds, and must be rejected without `effectAmountAdd`. Model it on `turnsStatuses` and `potencyStatuses`.
- Carry it through `resolveAbility` (`src/sim/abilities/state.ts`) as `effectAmountFor`, and apply it in `scaledEffect` (`numbers.ts`), including zone sub-effects. Grants without the field behave as now.
- Siphoning Lines: `amountKinds: ['heal']`, `cooldownAdd: -1`.
- Thrifty Wards: `amountKinds: ['ward', 'heal']`. Runic Ward and Interpose Ward keep their bonus.
- Update both talent descriptions and the Codex grant text (`src/ui/codex/renderers/talent.tsx`) to name what grows.

**Chill use** (`src/content/classAbilities.ts`)
- Add `{ kind: 'mpLeft', atLeast: 3 }` to Siphon Mend's second use-when group. The below-75% HP group is unchanged. Update the description.

**Design page:** update the Siphon Mend, Siphoning Lines and Thrifty Wards rows in `docs/design/m4-classes.html`, republish the artifact and update the index. The Runic Ward and Pyrecaster rows stay with ETH-359.

**Tests** (fixed seeds, hand-built maps)
- Hurt Runeward with a foe in reach: `bestByTag(ctx, 'heal')` returns Siphon aimed at that foe, and `isWounded` is false. With no foe in reach, on cooldown or without MP: no heal source.
- Finisher habit with a badly wounded foe 2 tiles away: it yields when Siphon is ready, and doesn't when it isn't.
- A heal lookup for an ally or a foe is unchanged.
- Numbers at Wits 12: unranked, each talent maxed, both maxed (5 / 15 / 6).
- At 75% HP or above: cast with 6 MP, not with 5. Below 75%: cast with 3.
- `amountKinds` schema checks and Codex text.

**Saves:** no format change. Existing builds keep their points and get the new numbers.
**Peer review:** High (AI rules, ability engine).

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Started. M5.6 Wave 4 on m56-wave-4, with ETH-357. Branch eth-356-siphon-mend-heal, worktree .claude/worktrees/eth-356. Spec approved by Nate.
- 2026-12-21: Built and verified. The lookup fix is in `candidatesOf`; the new `amountKinds` grant field limits a flat bonus to named effect kinds. Full suite: 3,943 tests pass, with typecheck and lint clean. T0 with no Runeward in the party: 20 of 20 hashes match in each dungeon. Codex text checked in the dev app. The M4 design page and its artifact are updated.
- 2026-12-21: Trace of MP use, 20 seeds per setup, one Runeward in a party of four, before and after. Share of steps where Runic Ward was wanted and ready but MP was under 3: Old Delve 1% and 1% without talents, 25% and 24% with both; Underfold 13% and 10% without, 56% and 48% with both. Within 15 turns of a chill-only cast, those steps fell from 6,514 to 1,904 in the Underfold with both talents. Wins there went from 8 to 6 of 20, within noise. Not tuned; numbers handed to ETH-360. Deferred: the 200-seed runs, on hold.
- 2026-12-21: PR [#318](https://github.com/nk3668/ethuathia/pull/318) into `m56-wave-4`. Self-review of the published diff found no issues. Peer review: High.
- 2026-12-21: Done. Nate authorized merging without a peer review, for this wave.
