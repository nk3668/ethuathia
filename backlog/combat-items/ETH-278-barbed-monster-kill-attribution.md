---
id: ETH-278
title: "Attribute Barbed monster trigger.struck kills to the monster"
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4.1
epic: combat-items
size: S
depends_on: [ETH-052]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Remove the !state.party.includes(actor.id) guard on TRIGGER_STRUCK killActor calls so Barbed monster kills credit the monster.

## Why
When `ETH-130` added `Thorned`, `src/sim/combat/strike.ts:164` guarded `killActor` after `TRIGGER_STRUCK` with `!state.party.includes(actor.id)`. Later, `ETH-052` added `template.barbed` (`src/content/eliteTemplates.ts:12-24`) with `trigger.struck` dealing 1 damage to adjacent melee attackers. When a Barbed monster's retaliation kills an adventurer, `killActor` is skipped, no `killed` event is emitted, and `death.ts` falls back to `"is killed by barbed"` instead of naming the monster.

## Acceptance criteria
- [x] Remove `!state.party.includes(actor.id)` from `src/sim/combat/strike.ts:164` so `killActor` runs symmetrically when `trigger.struck` kills a party attacker.
- [x] Add a regression test verifying `killed`, `fell`, and killer attribution when an adventurer dies attacking a `template.barbed` monster.

## Notes
Source: PR #224 (`ETH-052`, finding `S8-01`).
- Files: `src/sim/combat/strike.ts:161-166`, `src/content/eliteTemplates.ts:12-24`, `src/sim/combat/death.ts:90-115, 188-220`.

## Spec

- When an adventurer lands an adjacent blow that deals damage and the surviving
  Barbed monster's retaliation is lethal, credit the monster through `killActor`.
  Emit one `killed` event identifying the monster and adventurer, with
  `byParty: false`. Normal run settlement emits one `fell` event with the
  monster's ID, definition and display name, including its Barbed prefix. The
  existing death log and wipe summary use that attribution.
- Remove the party exclusion from the post-`trigger.struck` check in `strike.ts`
  and keep the HP and entity checks. The trigger's damage, adjacency and defender
  survival rules remain as designed. Keep Thorned kill credit and the normal
  party-fall lifecycle, including revival eligibility. Existing event and save
  schemas suffice. Earlier death records retain their recorded cause.
- Gemini's Wave 3 [PR #244](https://github.com/nk3668/ethuathia/pull/244) (ETH-273)
  touches `strike.ts`, `death.ts` and `run/end.ts`. Keep its aura-loss clamping
  when integrating and rerun its regression suite on the combined code. A lethal
  retaliation will use the party-victim branch of `killActor`, which ETH-273
  updates to clamp surviving party vitals.
- Add a fixed-seed, hand-built arena regression through a normal melee action
  and run settlement. Give the adventurer 1 HP and the Barbed monster enough HP
  to survive the blow. Assert that the retaliation caused the death, that one
  `killed` precedes one `fell`, and that the `fell` killer and a solo wipe's cause
  name the Barbed monster. Run the Thorned tests, `npm run check` and the 20-seed
  comparison against the implementation base. Investigate any hash differences
  and confirm whether they come from the corrected death attribution or its
  normal kill handling. Extended 200-seed runs are on hold.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed ETH-278 for M5.4.1 Wave 4 (ETH-278 and ETH-276) on m541 at 3d3bd92, branch m541-eth-278 in .claude/worktrees/m541-eth-278. Nate requested parallel work with Gemini's Wave 3 and approved GPT-6.2 Sol for both specs. Awaiting spec approval before implementation.
- 2026-12-13: Drafted the spec for Nate's review. Checked ETH-273 in PR #244 and included combined aura-loss verification in the test plan.
- 2026-12-13: Nate approved the Wave 4 spec.
- 2026-12-13: Implemented in c59906f. The regression reproduced missing credit before the fix and now verifies the events, death log and summary. All 56 focused tests passed. After integrating Wave 3 at 80ea43f, npm run check passed 3,215 tests across 268 files including ETH-273 and the headless test that timed out under concurrent load. Both 20-seed comparisons matched every state hash (3d3bd92 and 80ea43f). Extended 200-seed runs remain on hold. Opened [PR #246](https://github.com/nk3668/ethuathia/pull/246) against m541.
- 2026-12-13: Self-reviewed the published diff at 46ab08a against m541 (a2ad405) and the approved spec and acceptance criteria. No actionable findings, comments or CI results. Awaiting independent review.
- 2026-12-13: Independent review of PR #246 at 46c7853 found no blockers. Addressed the fixture suggestion by giving the Barbed hound 100 base and current HP so it survives the opening hit independently of its default HP. The three focused suites passed 26/26 and npm run check passed 3,215/3,215 across 268 files. This revision only changes the test and log, so the prior 20-seed comparison stands.
- 2026-12-13: Nate approved merging [PR #246](https://github.com/nk3668/ethuathia/pull/246) into m541. Gemini found no blockers. The test fixture follow-up at f75cb71 passed npm run check (3,215 tests). Both 20-seed comparisons matched. Extended 200-seed runs remain on hold. Wave 5 (ETH-282 and ETH-275) is with Gemini.
