---
id: ETH-308
title: Add the Trial Hall, a bonus section with a champion fight for XP and Mastery
type: content
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-14
updated: 2026-12-23
---

## Summary
A bonus section (ETH-293) opened by the **Trial Writ** chart. A sealed hall holds a challenge stone. Striking it calls a champion and its retinue. Beating them gives each survivor a burst of XP, banks a Mastery XP bonus at run end and pays Chart Fragments.

## Why
It is the one section whose reward is progression: in-run levels now, and Mastery that lasts. It's also the clearest risk choice of the set: the fight only starts when the party strikes the stone, so a party can open the hall and still decline.

## Acceptance criteria
- [x] A hall with a challenge stone (an ETH-116 encounter) and an exit. Striking the stone spawns a champion (elite-strength, scaled above the floor's Danger) and a small retinue, as an ETH-116 `spawn` outcome.
- [x] The AI strikes the stone under the same stance rules as entering a section (ETH-293), and not while anyone is below the stance's retreat threshold. A possessing player chooses freely. The trace says why.
- [x] When the champion dies: each surviving party member gains bonus XP (in-run levels), the run records a Mastery XP bonus for the classes in the party, added at run end with the other Mastery XP (§4), and the section pays its Chart Fragment award. Keep the Mastery bonus small (§4 says Mastery pacing is slow; amounts are set with Nate and checked in ETH-299).
- [x] Once per section per run. The stone can't be struck again, and a reload doesn't refresh it.
- [x] Log text, a Codex entry for the section, its chart and the champion, and tooltips.
- [x] Tests: fixed seed; striking spawns the champion; the reward pays only on the champion's death; fleeing leaves no reward; no reward twice.
- [x] Its own themed gate (ETH-303): a sealed stone arch carved with the champion's challenge.
- [x] The champion is two Danger above the floor and follows a fleeing party out. Add a "reward when this monster dies" outcome to ETH-116's set.
- [x] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Spec (approved by Nate, 2026-12-23)
- **Section:** `section.trial_hall`, 32x20 to 44x28. One open hall with rock pillars and the stone in the middle. Nothing hostile is there until it is struck, and the gate stays open. The Trial Writ chart already names it.
- **Stone:** used once, from an adjacent tile. It calls the champion at the floor's Danger + 2 and two retinue at the floor's Danger. The champion is marked elite (tier 2, so Rally applies) and drops no extra gear.
- **When the AI strikes:** on a visit, with the stance's entry rule checked again, the party gathered, no threat in sight and nobody below the stance's retreat threshold. If it declines, the trace says why and the visit can still end. A possessed member may strike at any time.
- **Reward:** paid once, when the champion dies, wherever on the floor and from whatever cause: 28 x depth XP to each living member on that floor, 75 Mastery per class at run end, and 10 Fragments. Nothing is paid if it is never killed. A wipe keeps the Mastery, as it does other Mastery.
- **After striking:** the visit isn't over while the champion lives, so every stance fights on under its normal fight and flee rules. Then the stance decides, as in other sections. The champion chases a fleeing party across the floor but doesn't take stairs.
- **Names and glyphs:** `feature.trial_arch` `Þ` sealed, `þ` open; `feature.challenge_stone` `Ð` ready, `ð` struck; `monster.trial_champion` `C`; `monster.trial_second` `c`. Check each in the bundled font.
- **Saves:** new fields are optional, so no `STATE_VERSION` bump.

**Build notes**

- New `src/content/trialHall.ts` and `src/sim/floors/trialHall.ts`, modeled on the two `silentBellfoundry.ts` files.
- `src/content/encounters.ts`, `encounterOutcomes.ts`: extend `spawn` with a Danger offset, a loot tier and a `prize`, using `scaledToDanger`. The prize is stored on the monster.
- `src/sim/combat/death.ts` (`killActor`): pay the prize on any death, through `grantXp` (new reason `trial`) and `fragmentsAwarded`.
- `sectionVerdict.ts`, `sectionVisit.ts`, `sectionReward.ts`: "the challenge still stands" holds the visit open. The strike conditions apply only to this section.
- `src/meta/mastery.ts` (`masteryShares`, `MasteryBonus`) and the run summary: a trial line, read from a run tracker's `extras`. Field Instructors raises it like the rest of the run-end bonus.
- Log, Codex and tooltip text, and the bestiary count bounds.

## Notes
- Does the champion follow the party out of the hall? The default is yes, like any monster. Pick a different rule in the spec if it makes the section a trap with no escape.
- A champion is a monster with a template (elite traits), not a new kind of entity. It could reuse the boss rally logic (ETH-238) for its retinue.

## Log
- 2026-12-14: Created by Claude at Nate's request (two section types from Claude, two from Gemini).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 16. Also depends on ETH-376, split from ETH-303.
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-16` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-23: Nate decided: the champion and its retinue are new monsters, 28 bonus XP per depth for each survivor, and 75 Mastery for each class.
- 2026-12-23: Spec approved by Nate. Started on `eth-308-trial-hall`, from `m56-wave-16`; worktree `.claude/worktrees/eth-308`. Sonnet builder, Opus review. Peer review: High, waived for this wave (above).
- 2026-12-23: Built on `eth-308-trial-hall` with tests and docs. As built: "the stance's retreat threshold" is read as each member's flee line; a declined stone ends the visit and is not come back for; the champion chases by the ordinary monster rules. T0 identity runs not yet done.
- 2026-12-23: Done in [#370](https://github.com/nk3668/ethuathia/pull/370). 4,704 tests pass. A fresh-context Claude review found no blockers; its fixes: a declined stone no longer repeats in the log, the prize texts say "before bonuses", and tests cover the gathering and an enemy in sight. T0 with sections off, 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`, matches the wave branch in every state hash. With sections open on the same setups, no run hit the cap and neither stuck event during a section visit was in the Trial Hall. For ETH-299: the champion caused 6 of 19 deaths in the fresh solo runs.
