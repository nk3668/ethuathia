---
id: ETH-461
title: More unique-effect legendaries for the Old Delve and Underfold
type: feature
status: done
priority: P2
milestone: M6.2
epic: combat-items
size: M
depends_on: [ETH-351]
created: 2026-12-28
updated: 2027-01-01
---

## Summary
Expand the unique-effect legendary pool beyond the initial six Underfold artifacts shipped in ETH-351: add 2–3 unique-effect legendaries to the Old Delve (currently 0) and 4–6 more to the Underfold covering caster, healer, debuff, and trap-synergy niches.

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Right now all six unique-effect legendaries (`Clinkerplate`, `Tidewright’s Crown`, `Hushcord`, `Cinderfork`, `Muster-Board`, `The Short Straw`) drop only in the Underfold, leaving Old Delve players without a taste of unique effects during early/mid progression. In 20-seed Underfold baseline runs, early/mid drops also concentrated heavily on `Clinkerplate` and `Cinderfork` (508 combined fires vs. 1 `Hushcord` save and 0 from the others).

## Acceptance criteria
- [x] 2–3 unique-effect legendaries drop in the Old Delve using the existing `legendary` field and exclusive pool rules
- [x] 4–6 additional unique-effect legendaries expand the Underfold pool across caster, healer, debuff, and trap-synergy roles
- [x] Unidentified items give nothing away (`isItemIdentified` secrecy across tooltip, name, snapshot, trace, and Codex)
- [x] AI gear weighing counts each effect via `gearPoints` without equip/unequip oscillation
- [x] `RunConfig.legendaries` off (`--no-legendaries`) disables the new legendaries cleanly

## Notes
- Follow the `ETH-351` pattern: register new `only: true` legendaries last in `src/content/exclusiveArtifacts.ts` so existing exclusive rolls stay stable.
- Revisit `bestiary`/artifact count tests and Codex copy during spec approval.

## Spec (approved by Nate, 2026-12-30)

**Outline**
- **Adds:** three legendaries to the Old Delve (its first) and six to the Underfold (12 with the current six).
- **Player sees:** the effect in the tooltip and Codex once identified, and a log line when it fires.
- **AI:** healer effects count only for adventurers who can use them. No other AI change.
- **Out of scope:** balance, drop rates, pathing over traps, and existing artifacts.

| Item (base) | Floors | Unique effect, first numbers | AI points |
|---|---|---|---|
| **Quitting Time**, dagger (`trail_dirk`) | Old Delve 4–7 | On a kill, the wearer heals 5 HP | 6 |
| **Emberwick**, staff (`ironshod_staff`) | Old Delve 4–8 | Blows and abilities deal 30% more damage to Burning, Bleeding or Poisoned foes | 7 |
| **Candlemother**, amulet (`hearthstone_amulet`) | Old Delve 5–9 | Healing abilities restore 40% more HP to anyone below 40% HP | 6, healers only |
| **Tripwright's Gloves** (`grip_gloves`) | Underfold 7–12 | Traps the wearer sets off do nothing to them | 4 |
| **Arm's Length**, staff (`ironshod_staff`) | Underfold 7–12 | Struck from beside them while below 50% HP, the wearer shoves the attacker back 2 tiles | 5 |
| **Runner's Due**, bow (`recurve_shortbow`) | Underfold 13–18 | On a kill, the wearer is Hasted for 3 turns | 6 |
| **Grudge-Tally**, ring (`garnet_signet`) | Underfold 13–18 | 30% more damage to Weakened, Exposed, Hobbled, Chilled or Rooted foes | 7 |
| **Mender's Thimble**, amulet (`hearthstone_amulet`) | Underfold 13–18 | Whoever the wearer's abilities heal also loses one harmful status | 7, healers only |
| **Ashen Litany**, staff (`salt_runed_staff`) | Underfold 19–21 | On a kill, the ground there burns for 3 turns: 4 damage a turn to foes within 1 tile | 8 |

**Nate's decisions (2026-12-30):** nine items, including a bow; trap protection rather than a disarm effect; healer effects count only for healers.

**Rules**
- Each gets modest plain stats, below others of its tier, as in ETH-351.
- **Trap protection** covers the wearer only. The trap is still used up, and a clatter line still wakes what is near. A failed disarm is covered too. The log says the gloves did it.
- **"Healer"** means an adventurer who currently has a cast ability whose direct `heal` effect can reach an ally (`to: 'other'`). Self-heals (Second Wind, Siphon Mend), triggered heals (Blood Tithe), zone ticks and regeneration don't count. Only the AI weighing uses this: the effects work for any wearer on any cast heal, their own included, and the item text says what they cover.
- Ashen Litany's fire can kill and so start another fire. It never hurts the party.

**Implementation**
- All nine go last in `src/content/exclusiveArtifacts.ts` with `only: true`, so existing exclusive rolls don't move. That file is at 401 lines: put them in a new `src/content/legendaryArtifacts.ts`, imported after it.
- **Seven reuse existing effects:** `trigger.kill` with `heal`, `applyStatus` or `createZone`; `trigger.struck` with `belowHpPct`, `adjacentOnly` and `pushBack`; `conditional` damage and healing.
- **New, small:**
  - `LegendaryDef.trapProof`, read in `springTrapAt` (`src/sim/traps/spring.ts`) before `apply`.
  - One trigger kind for "healed someone with an ability", fired in `src/sim/abilities/cast.ts` once per recipient per cast.
  - `LegendaryDef.healersOnly`; `legendaryPoints` (`src/sim/items/legendary.ts`) takes the wearer. Its callers are in `gearVerdict.ts` and `gearUpgrade.ts`.
- No save version bump expected: no new state fields.
- Docs: `GAME-DESIGN.md` (legendary paragraph), `ARCHITECTURE.md` (legendary effects), and the points table in `DIFFICULTY_PHILOSOPHY.md`.

**Key tests** (extend `test/sim/legendaries.test.ts` and `exclusiveArtifacts.test.ts`)
- Each effect fires inside its condition and not just outside it.
- Every trap kind against the gloves: walked onto, shoved onto, and a failed disarm.
- Unidentified, nothing shows in the name, tooltip, snapshot, trace or Codex (§11.6 guards).
- A healer prefers the healer items and a Vanguard doesn't. No swap cycles, using the existing cycle tests with a healer and a non-healer.
- Pool counts: 7 Old Delve, 18 Underfold. With legendaries off, both pools are as today.

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 1, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Nate approved the spec: nine items, trap protection, and healer effects that count only for healers.
- 2026-12-30: Claude claimed it on `eth-461` in `.claude/worktrees/eth-461`, M6.2 wave 1 (`m62-wave-1`).
- 2026-12-30: Nate settled who counts as a healer: anyone with a cast ability that directly heals an ally. The approved wording would have counted a Vanguard through Second Wind.
- 2026-12-30: Built (bfcac8a8, 70bad5e1, 5c0e759c). Left open by the spec: the trigger for a cast heal is `trigger.ability_heal`, and Second Wind's splash is now a share of the plain heal, so Candlemother judges each ally's own HP. Nothing changes without Candlemother.
- 2026-12-30: Checks by the building agent on 5c0e759c: typecheck, lint and `validate:content` pass, and 6,885 of 6,885 tests. T0 (20 seeds, `--no-legendaries`, against cdba23ca) is identical in both dungeons; it ran on 70bad5e1, and the later commit is test-only.
- 2026-12-30: Smoke, 20 seeds in each dungeon with legendaries on: no crashes or invariant failures. A second Underfold run that forced the items on saw all nine fire.
- 2026-12-30: For the balance pass, from the ordinary smoke runs: Arm's Length dropped in 7 of 20 and nobody put it on. Candlemother was worn in 1 and never fired. Runner's Due and Mender's Thimble dropped once each, unworn. No run reached Ashen Litany's floors.
- 2026-12-30: Claude checked scope, logs and the browser on 5c0e759c: all nine effects with their log lines, all nine tooltips, eight Codex entries and the hidden undiscovered one, no console errors. No findings.
- 2026-12-30: Done, [PR #508](https://github.com/nk3668/ethuathia/pull/508) into `m62-wave-1`. Peer-review priority High; the review comes with the wave PR.
- 2027-01-01: Codex's [wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8284194583) approved this at 07d2f9fa with no blockers. Its two suggestions for tests are filed as ETH-479.
