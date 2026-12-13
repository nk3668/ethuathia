---
id: ETH-264
title: Include sleeping monsters in area effects and targeting previews
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4.1
epic: ui-shell
size: M
depends_on: [ETH-206, ETH-097]
created: 2026-12-12
updated: 2026-12-13
---

## Summary
Include sleeping monsters in hostile area effects and show the same targets in the possessed targeting preview. Protect fellow adventurers from friendly fire.

## Why
With only a sleeping enemy inside Taunt’s radius, the preview allows confirmation and lists one target. The simulation finds zero eligible targets and rejects the cast.

## Acceptance criteria
- [x] Allow Taunt against sleepers alone. Include every monster in the valid area, awake or asleep, for caster-centered effects and enemy-centered splash. Check mixed groups, radius boundaries and caster sight. Hostile effects spare fellow adventurers.
- [x] Match the preview to resolution and identify visible sleeping targets with a visual cue that works without color. Confirm normally without a second prompt.
- [x] Warn about cast noise when visible sleepers are within noise range of the impact. Reveal no hidden monsters and consume no randomness in the preview.
- [x] Disable confirmation and explain why when an immediate cast has no valid targets. Keep targeting open and spend no resources. Preserve direct attacks on sleepers and valid empty-tile zone placement.
- [x] Keep ordinary AI threat selection and stealth behavior intact. Verify a resolved area cast includes sleepers even when the AI chose an awake primary target.

## Notes
The review covered PRs #188, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/input/targetEval.ts](../../src/ui/input/targetEval.ts).

## Review decisions
1. **All monsters in the area.** Sleep grants no immunity, including to Taunt. Keep existing range, sight, terrain and resistance rules. Separate the AI's choice to engage from the list of actors affected by a cast. See [combat rules](../../src/sim/combat/rules.ts) and [area targeting](../../src/sim/abilities/targets.ts).
2. **Visual cue.** Proposed presentation pending visual review. Retain the existing map `z` and affected ring, use a contrasting color for targeted sleepers, and label them asleep in the targeting HUD. Treat sleep as information, without a confirmation prompt.
3. **B.** Show a generic noise warning for currently visible sleepers at risk. Distinguish possible noise wakes from direct effects. Preserve [ETH-261](../combat-items/ETH-261-ground-zone-alerts.md) for zone pulses.
4. **A.** Explain a genuinely empty target set and disable confirmation. An all-sleeping group is a valid target.

## Approved implementation spec

### Cast resolution and AI

- Include every living hostile on the caster’s floor and in the caster’s sight within the resolved radius, including sleepers. Measure Taunt from the caster and Cleave splash from the named enemy. The radius includes its edge and diagonals. Only the primary target needs to be within cast range. Respect walls, closed doors, faction, and existing effect and resistance rules. Keep a stable entity ID order and count the primary once. For a possessed adventurer, friendly actors, neutrals and dead actors are ineligible.
- Use the same immediate area rules in `targets.ts` for cast validation and execution and in `targetEval.ts` for the snapshot-based preview. Reuse the sim’s faction and distance rules and the caster’s field of view. Preserve direct targeting of a living sleeper and apply changes through the normal `cast` action, including when the AI picks an awake enemy.
- Keep `visibleEnemies`, direct AI candidate selection and the awake-only affected set used for AI scoring and `useWhen`. In particular, a sleeper alone must not prompt AI Taunt, and an awake primary plus a sleeper must not satisfy Cleave’s two-foe AI threshold. A Cleave that qualifies on awake foes also resolves its splash against sleeping foes in range. Leave the AI’s ground-zone planning and ETH-261 pulse, resistance and wake rules intact.

### Possessed picker

- Label sleepers in the existing target and affected summaries. A Taunt against one sleeper reads “Affects Gloam rat (asleep) · 1 target”. A mixed group could read “Affects Moss tender and Gloam rat (asleep) · 2 targets”. Keep the map’s existing `z` and affected ring. Confirm once through the usual picker controls.
- When a valid cast preview has a currently visible living sleeper within the sim’s noise radius of the impact, show “Cast noise may wake nearby sleepers.” The impact is the caster for a caster-centered cast, the named target for an enemy or ally cast, or the selected tile for a ground cast. Use `NOISE_RADIUS` and the same inclusive distance as `makeNoise`, which can carry around corners. Use only current actors from the shown floor snapshot and make no wake rolls while aiming. Actors eligible for the cast still need the caster’s own sight for immediate areas. The warning can include sleepers currently visible to another party member and adds no names, map marks or counts.
- Keep the picker open and send no command when an immediate cast has no eligible target. A radius-2 Taunt shows “No foes within 2 tiles” and disables Confirm. Apply the same check to keyboard confirmation, a repeat of the cast hotkey and a map click. An open, visible tile in range remains valid for a ground zone, including an empty Mire Rune tile. The zone preview shows current visible occupants covered by the pulse footprint and the zone’s existing faction rules. Status resistance and later pulses resolve in the sim.

### Presentation choices

- **Map cue.** Recommend a contrasting affected ring around sleeping targets alongside the existing `z` and HUD label. The same information remains readable in grayscale. A dashed affected ring would add another shape cue, but it could be confused with the existing dashed area outline at small tile sizes.
- **Noise warning.** Recommend one line whenever a visible sleeper is within hearing range, even if that sleeper is in the affected list. This covers the sound and direct effect independently. Warning only for sleepers beyond the footprint would be quieter, but a sleeper inside a zone can resist the direct effect and still wake from noise.

### Save impact and verification

- Existing saves use the same sleep flag, commands and state schema. No migrations or version bumps. The preview uses the existing read-only snapshot fields.
- Test sleeper-only Taunt, mixed groups, both radius boundaries, primary range versus splash reach, caster sight through walls and doors, different floors, neutral actors and allies. Check the actual `abilityUsed` target IDs and outcomes against the preview on the same fixture. Verify unchanged AI candidate selection and a resolved AI splash hitting a sleeper, plus direct attacks against sleepers.
- Test the HUD text and map cue, valid confirmation without a prompt, empty immediate cast with no turn, MP, cooldown or reagent spent, and empty ground-zone placement. Exercise the noise edge at 8 versus 9 tiles from impact, ally-visible versus hidden sleepers, and unchanged RNG and sim state while aiming. Check desktop and tablet layouts and the browser console.
- Run `npm run check`, a 20-seed identity comparison against `m541` with `DEFAULT_SLEEP_CHANCE` temporarily set to zero in both comparison builds as in ETH-097, and a 20-seed smoke run with normal sleeping and an area-capable loadout. Extended runs remain on hold.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
- 2026-12-12: Nate chose all monsters in the area except fellow adventurers, a visual sleep cue, generic noise warnings and disabled confirmation for invalid casts. Scope includes simulation behavior and preview parity. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 2 on `m541`. Nate will review the item spec before implementation.
- 2026-12-13: Nate requested parallel specs for M5.4.1 Wave 2 (ETH-263 and ETH-264). Codex claimed ETH-264 on `m541-eth-264` in `.claude/worktrees/m541-eth-264`, targeting `m541` at `abbdc2f`. Awaiting spec approval before implementation.
- 2026-12-13: Drafted the implementation spec for Nate’s review, including awake-only AI selection, affected-target cues and the cast-noise warning.
- 2026-12-13: Nate approved the implementation spec at `5d60643`, including the summary wording, contrasting ring with the map’s `z`, and generic warning for visible sleepers within noise range.
- 2026-12-13: Implemented and tested immediate area targeting, awake-only AI selection, sleeper labels and rings, and impact-based noise warnings. Typecheck, lint, and 125 focused simulation and UI tests passed.
- 2026-12-13: [PR #243](https://github.com/nk3668/ethuathia/pull/243) targets `m541`. At `7174058`, `npm run check` passed (3,189 tests across 267 files). Edge at 1440 and 980 pixels showed a sleeping Gloam rat and noise warning without console errors. Enter sent one valid Taunt. An empty area disabled Confirm and stayed open without a command. Removed the misleading invalid-cast hint and covered both lethal splash cases, one surviving packmate or none. No save changes.
- 2026-12-13: T0 against `abbdc2f` with Taunt and Cleave matched 20/20 hashes with sleep disabled in temporary copies. The normal-sleep smoke and comparison also matched 20/20 hashes, 20 victories, no turn caps and the same 18 stuck detections across nine runs. Extended 200-seed runs remain on hold.
- 2026-12-13: Post-opening self-review of `7174058` verified the published patch matched the tested diff, including hostile targets, AI selection, visibility and input checks. No comments or CI results were present at that check. I missed the similar amber colors and had not pushed the review records when Gemini reviewed the PR. Gemini requested these fixes and suggested anchoring area clicks and aligning zone events with the preview.
- 2026-12-13: `6bc2af7` uses blue for sleeping targets alongside the existing z and HUD label. Caster-centered clicks keep the cursor on the caster. The 69 focused UI tests passed. Merged `m541` at `25a81df`, keeping ETH-263 done and ETH-264 pending review.
- 2026-12-13: Addressed both blockers and both suggestions from Gemini’s review of `7174058`. At `62640e3`, party zone casts report the same visible occupants as the preview, including sleepers seen by an ally. Hidden occupants contribute no ID, definition or name to the cast event. AI scoring and pulse effects stay unchanged. The 72 focused simulation tests passed.
- 2026-12-13: Rechecked [PR #243](https://github.com/nk3668/ethuathia/pull/243) at `62640e3` against `25a81df`. The published patch matched the tested changes. No remaining findings, new comments or CI checks. Full `npm run check` passed (3,196 tests in 267 files). Edge showed blue and gold rings together with an asleep label and no console errors. Invalid clicks kept the cursor on the caster and sent no command. T0 matched all 20 sleep-disabled hashes against the original baseline. With normal sleep, the 20-seed Mire Rune comparison matched all hashes against `25a81df`, including nine wins, eleven wipes and no turn caps. Extended runs remain on hold. Awaiting independent re-review.
- 2026-12-13: Gemini approved [PR #243](https://github.com/nk3668/ethuathia/pull/243) at `d9c0a59` against `25a81df` after verifying both blockers and both suggestions were resolved. All 3,196 tests passed and both 20-seed comparisons matched. Extended runs remain on hold. This closes M5.4.1 Wave 2 on `m541` with ETH-263 ([PR #242](https://github.com/nk3668/ethuathia/pull/242)) and ETH-264. After the context reset, Wave 3 starts with ETH-265 followed by ETH-270.
