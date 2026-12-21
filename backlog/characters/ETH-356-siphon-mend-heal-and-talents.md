---
id: ETH-356
title: Make the AI see Siphon Mend as a self-heal and retune its talents
type: bug
status: idea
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
- [ ] An ability whose heal lands on the caster counts as a self-heal when it has a valid foe, and not when no foe is in reach.
- [ ] Fixed-seed AI tests cover a hurt Runeward with and without a foe in reach, with a habit that should yield.
- [ ] Nate picks the talent numbers: heal only, or both with smaller steps, and a cooldown cut that fits a 10-turn base. The talent text matches.
- [ ] Review the second use condition (any unchilled foe, even at full HP). Check in traces whether it spends the MP Runic Ward needs.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
