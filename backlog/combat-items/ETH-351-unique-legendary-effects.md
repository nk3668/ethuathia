---
id: ETH-351
title: Unique-effect legendaries and artifacts beyond stat bundles
type: feature
status: done
priority: P2
milestone: M6
epic: combat-items
size: M
depends_on: [ETH-045, ETH-218, ETH-294, ETH-166]
created: 2026-12-21
updated: 2026-12-26
---

## Summary
Introduce truly unique legendary/artifact gameplay effects that go beyond flat stat modifiers, split out from the ETH-166 Underfold balance pass per Nate's decision (2026-12-21).

## Why
ETH-166 added 25 clean-room Tier II/III deep equipment bases, D14/D19 affix tiers, 3 deep-only affixes, and `+4/+5` deep enchant caps so Underfold gear progression climbs smoothly past floor 12. Existing artifacts and dungeon exclusives still rely mainly on stat bundles and standard triggers. Giving top-tier legendaries bespoke, readable mechanics makes deep finds exciting without muddying the ETH-166 tuning pass.

## Acceptance criteria
- [x] The six legendaries exist, each with its unique effect, a log line and Codex and tooltip text
- [x] Hushcord saves its wearer once per run, across save and load and a hand-over
- [x] Unidentified, a legendary gives nothing away
- [x] The AI counts the effect when it weighs gear, says so in the trace and never swaps back and forth
- [x] The Old Delve is unchanged, and the Underfold is with the switch off
- [x] `npm run check`, `npm run validate:content` and an Underfold smoke run pass

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** six Underfold artifacts with a unique effect: three upgraded, three new.
- **Player sees:** the effect in the item's tooltip and Codex entry, and a log line when it fires.
- **Out of scope:** the Old Delve, final balance, new drop rules, and effects activated by hand.

**Nate’s decision (2026-12-26):** three upgraded and three new.

| Artifact | Floors | Unique effect (first numbers) |
|---|---|---|
| Clinkerplate, body armor (upgrade) | 7–12 | Struck while below 40% HP: gain a Ward of 5 for 3 turns |
| **Cinderfork**, axe (new) | 7–12 | A hit also deals 3 damage to one other foe beside the target |
| **Muster-Board**, shield (new) | 13–18 | On a kill, the wearer and adjacent allies gain a Ward of 6 |
| **The Short Straw**, ring (new) | 13–18 | +50% damage to foes below 35% HP |
| Tidewright's Crown, cap (upgrade) | 19–21 | On a kill: 2 turns off all cooldowns and 3 MP back |
| Hushcord, amulet (upgrade) | 19–21 | Once per run, a blow that would kill the wearer leaves them at 50% HP |

**Rules**
- The upgraded three keep their current stats. The new three get modest stats, below others of their tier.
- **Hushcord's save belongs to the amulet, not the wearer.** Handing it over doesn't renew it, and the tooltip says when it is used up. A class's own save fires first, so the amulet isn't wasted.
- **Drops** follow the existing exclusive rules: at most one of each per run, on one seeded floor.
- **The AI values the effect.** Today it judges artifacts on stats, with worth only as a tiebreak, so it would often leave these in the pack. Each effect gets a fixed value in the gear weighing, shown in the trace, and counted only once the item is identified. Hushcord's drops to 0 after its save is used.

**Implementation**
- `src/content/artifacts.ts`: optional `legendary { bundle?, fatalSave?, gearPoints }`, kept apart from `bundle` so it can be switched off cleanly. Defs in `exclusiveArtifacts.ts`.
- **Reuse:** `trigger.struck` with `belowHpPct` (Clinkerplate), the `ward` effect with a new `alliesWithin` (Muster-Board), `conditional` damage (Short Straw), `cutCooldowns` and `restoreMp` (Crown).
- **New:** `trigger.kill`, fired beside `fireKillTriggers` in `combat/death.ts`; one effect kind, `arc`; an item-borne save in `DAMAGE_INTERCEPTORS`, after `interceptFall`.
- **Used-up save:** a new optional item field with its own `ItemPropertyKind`, which never stacks and is replaced rather than edited, as the worn-bundle cache requires.
- **AI:** add `gearPoints` to the weighing in `items/equipment.ts` and `gearValue.ts`. Hover comparison (`gearCompare.ts`) names the effect.
- `RunConfig.legendaries`, set by Prepare, with harness flag `--no-legendaries`: off removes the new three from the pool and the effects from the other three.

**Key tests**
- Each effect fires when it should and not just outside its condition. `arc` can't chain into itself or hit allies.
- The save covers a blow, a poison tick and a trap; works once; survives save and load and a hand-over.
- An unidentified legendary shows nothing in the name, tooltip, snapshot, trace or Codex.
- The AI puts one on over slightly better plain gear, never swaps back and forth, and may replace Hushcord once it is used.
- Guards extended for the new effect kind and item property (`docs/ARCHITECTURE.md` §11.6).

## Log
- 2026-12-21: Split out from ETH-166 during the Underfold balance pass (Nate).
- 2026-12-25: Nate kept this in M6. M6 wave 6, beside ETH-226 (Nate approved the wave plan).
- 2026-12-26: Nate approved the spec: three stat-only artifacts gain an effect and three new ones join.
- 2026-12-26: Started in M6 wave 6 on branch `eth-351`, worktree `.claude/worktrees/eth-351`, into `m6-wave-6`.
- 2026-12-26: Built (617eb836 to 0d962a16). Numbers the spec left open: gear values Clinkerplate 5, Cinderfork 8, Muster-Board 7, The Short Straw 8, Tidewright's Crown 6, Hushcord 12; Muster-Board's Ward lasts 3 turns.
- 2026-12-26: Spec corrected during the build: Muster-Board gives its Ward directly. A one-turn zone added two misleading log lines and a map overlay.
- 2026-12-26: Agent review of f942a906: no blocker. Its text and trace findings are fixed in 0d962a16. My own read of the diff found nothing more.
- 2026-12-26: Checks by the building agent on 0d962a16: typecheck, lint and `validate:content` pass; 6407 of 6408 tests pass, and `forks.test.ts` timed out under load and passed alone. T0 (20 seeds, version matched) is identical in both dungeons with legendaries off, and in the Old Delve with them on.
- 2026-12-26: Smoke on f942a906 (20 Underfold seeds, legendaries on): no crashes. Only Clinkerplate was worn; Cinderfork was picked up but never put on; the other four never appeared, so only unit tests cover those five.
- 2026-12-26: For the balance pass: Clinkerplate renews its Ward on every blow below 40% HP (211 times in 20 progressed runs of four).
- 2026-12-26: Done, PR #438 into `m6-wave-6`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Browser check on the merged wave, on a staged floor: all six effects fire with their log lines, the five tooltips opened are right (Tidewright's Crown wasn't opened), and the Codex shows the unique effect for five discovered entries (Muster-Board wasn't opened) and hides undiscovered ones. No console errors. A follow-up on names that start with "The" is ETH-439.
- 2026-12-26 — Codex reviewed [wave 6 PR #440](https://github.com/nk3668/ethuathia/pull/440) at 340b0858. Staged Edge checks covered all six effects and their tooltip and Codex data. The 20-seed comparisons against d729037c matched after excluding version, feature flags and prompt state with both features off in both dungeons and on in the Old Delve. All 20 progressed four-member Underfold runs ended in wipes.
- 2026-12-26 — Codex verified the gear scores and Hushcord’s spent value in the difficulty guide on 7c1fc4e5. Content validation passed. ETH-167 should check Clinkerplate’s repeated Ward. Extended runs remain deferred and ETH-439 tracks the naming issue.
