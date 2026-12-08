---
id: ETH-198
title: "The Mistcaller: a fifth class, an elemental caster with heal-over-time, fire and water trees"
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-160]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-07
---

## Summary
A new casting class. Its three talent trees are a healing tree built on heals over time, a fire tree and a water tree. It is the guild's second healer: the Lorekeeper stays the best healer (direct and area heals, resurrection), and this class heals by keeping heals over time running on the party ahead of the damage.

## Why
Nate (2026-12-04): "Let's make another casting class that has a healing specialization talent tree for casting heal of times. Its other trees should be like Fire casting and Water casting, I'll let you name them." It gives the party a second support pick with its own healing style, and a caster that deals damage, which the guild doesn't have.

## Names (confirmed by Nate, 2026-12-04)
- **Class: Mistcaller.** Fire meets water and makes mist.
- **Wellspring** (healing): heals over time on one ally, then on several. Later nodes make them last longer or tick harder, and add a small burst when one ends early. The capstone is a lasting spring on the floor that heals allies standing in it.
- **Pyre** (fire): damage and burns. Single-target bolts, burning damage over time and area fire. A taste of control (a fear from fire).
- **Undertow** (water): control and protection. Chill (slow), root, push back, a water ward, and cold damage that slows.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): lore, attributes and growth, kit, starting abilities, default tactics and unlock
- [x] Class definition in `src/content/classes.ts`: attributes and growth, kit and upgrade kit, trinket, stamp and class default tactics (likely Healer · Back line)
- [x] 1–2 starting abilities from the ability engine (ETH-037), including its minor heal over time, each with ability tags. Its spells cost MP as well as having cooldowns
- [x] Unlocked through the town like the other classes (default: a Guild Hall node; settle in the spec)
- [x] Its three talent trees are ETH-204
- [x] Codex, tooltip and log text for the class and every ability
- [x] The harness can field it (`--class`, `--classes`), and the T0 identity check passes with it unowned

## Spec (approved by Nate, 2026-12-07)
- **Class (`class.mistcaller`):** `tags: ['scholar', 'elemental']`, starting attributes `{ brawn: 5, finesse: 9, wits: 12, grit: 8 }` (34 pts), growth `+3.25/lvl` avg (`brawn 0.25`, `finesse 0.75`, `wits 1.5`, `grit 0.75`).
- **Proficiencies & Kit:** `['staff', 'sling', 'light']`, base kit `['item.sling', 'item.ashwood_staff', 'item.quilted_jerkin']`, Smithy Tier-1 upgrades `weapon: 'item.steambound_staff'` (`+1 dmg, +2 MP, +1 eva`), `ranged: 'item.stitched_sling'`, `defense: 'item.mistweave_coat'` (`+1 armor, +1 eva, +1 MP`), trinket `'item.sea_glass_pendant'` (`+2 HP, +3 MP`), default stamp `'nimble'`. All three new items are issued-only (no `loot` field).
- **Starting Abilities (`src/content/classAbilities.ts`):** `ability.spring_rain` (`['heal']`, ally within 5, cd 6, 3 MP, `status.renewing` potency 2 for 6t, `hpBelow: 80` & `lacksStatus: 'status.renewing'`, `prefer: ['engaged', 'lowestHp']`) and `ability.ember_bolt` (`['damage', 'ranged']`, enemy within 6, cd 2, 2 MP, `2–4 + floor(wits * 0.25)` spell damage, `mpLeft: 3`).
- **Tactics (`src/content/tacticsClassRoles.ts`, `tactics.ts`):** class-only role `ROLE_TIDEWEAVER` (`tactic.tideweaver`, tends allies < 80% HP before hanging back; `+2 MP` favor); `+2 MP` favor on `ROLE_HEALER` and `+1 evasion` on `RANGE_BACK_LINE`; default tactics `Tideweaver · Back line · Casters` (`FOCUS_CASTERS` rather than `FOCUS_STRONGEST` because `FOCUS_STRONGEST` is Library-unlocked and class defaults must use only starter tactics).
- **Guild Hall Unlock:** `upgrade.mistcaller_training` (*Mistcaller's Charter*), Guild Hall Tier II (`tier: 6, column: 3`), `900 Renown`, revealed at `reachDepth: 8`.

## Notes
- Original names and lore only (`CLAUDE.md` §9, clean-room).
- The Lorekeeper's trees are Mending, Hexcraft and Insight (ETH-203), not elemental, so the two casters don't overlap.
- Its heals over time need the heal-over-time status from the status-effects work in M4 (ETH-199).
- Adding a fifth class touches the tests that list the classes (`test/sim/starterClasses.test.ts`, `test/meta/smithyKit.test.ts`, `test/meta/classUnlocks.test.ts`), the Smithy text that lists each class's kit pieces (`src/content/town/smithy.ts`), and new kit, Tier-1 upgrade and trinket items. The Codex, Prepare and the harness `--class` flags already handle any class.
- **Owner:** Claude, unless Nate gives this item and ETH-204 to Gemini as its fourth M4 item (decided later).

## Log
- 2026-12-04: Created from Nate's request during M4 planning.
- 2026-12-04: Nate confirmed the names Mistcaller, Wellspring, Pyre and Undertow. Trees split out to ETH-204.
- 2026-12-04: M4 plan: a possible fourth Gemini item with ETH-204; until then Claude's. Its starting abilities stay in this item (ETH-205 covers the other four classes).
- 2026-12-05: Stage 2 decided by Nate: the Mistcaller's trees (ETH-204) are approved as drawn. There is no default talent build: recruits roll theirs (ETH-217). The class still needs its default tactics.
- 2026-12-07: Spec approved by Nate and implemented on `eth-198-mistcaller-class`. Verified `npm run check` (208 files, 2554 tests), `npm run validate:content` (0 problems; `class: 6`), `npm run build`, 20-seed T0 identity check (`--compare origin/main`: 0 deltas, 20/20 matching hashes), 20-seed solo `--class mistcaller` (16/20 wins = 80.0%, 0 stuck), and 20-seed 3-party `--classes vanguard,mistcaller,outrider` (20/20 wins = 100.0%, 0 deaths, 1 stuck on seed 8). Moved to `pending-review`.
- 2026-12-07: Claude review. Merged `main` (54db912) into the branch: conflicts in `docs/VISUAL-DESIGN.md` (item glyph row: kept main's "thrown flask or reagent" and Calling salt beside the Mistcaller items) and `src/sim/combat/tacticRoles.ts` (`act.tend_ally`: kept main's fallen-ally revive loop for `heal` from ETH-173 first, then the branch's candidate-based hurt-ally pick, so a Mistcaller's area/ranged-ally heals and Spring Rain are chosen by the ability engine). Reviewed the class, abilities, kit items, Tideweaver role, Guild Hall node and tests against the spec, CLAUDE.md and ARCHITECTURE §11.6: no defects found; class abilities are plain `ClassDef.abilities`, so the ETH-206 ability bar and possessed casting pick them up with no UI change. Verified after the merge: `npm run check` (219 files, 2643 tests), `npm run validate:content` (0 problems), `npm run build`, 20-seed T0 vs `main` (all metrics 0 delta, 20/20 identical hashes), 20-seed `--class mistcaller` smoke (80% win, 20% wipe, 0.20 deaths/run, depth 7.5, Tideweaver 1.9 hits/run).
- 2026-12-07: Done. Reviewed and verified by Claude (check 2643, T0 identical, also with a Lorekeeper healer party); merged on Nate's word in PR #194.
