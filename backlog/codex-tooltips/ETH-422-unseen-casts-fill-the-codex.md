---
id: ETH-422
title: Stop abilities used out of sight filling in their Codex entries
type: bug
status: done
priority: P2
milestone: M6.1
epic: codex-tooltips
size: S
depends_on: []
assignee: antigravity
created: 2026-12-25
updated: 2026-12-30
---

## Summary
When a monster uses an ability where nobody in the party can see it, the ability's Codex entry is still marked as used and opens up.

## Why
The Codex should fill in from what the party has seen (`CLAUDE.md` §8). An entry can name monsters that use the ability, so it may reveal one the party hasn't met.

## Acceptance criteria
- [x] An ability used by a monster out of the party's sight discovers nothing.
- [x] The same goes for abilities that trigger by themselves (`abilityTriggered`).
- [x] What the party uses, and what it sees used, is discovered as now.
- [x] A test covers each case with the events a real cast sends.

## Notes
`discoveries.abilityUsed` in `src/sim/combat/index.ts` marks every ability it is told about, and `runCast` in `src/sim/abilities/cast.ts` sends the event whether or not the caster is seen. ETH-416 fixes this for Hatch only. Decide what the player should learn when an adventurer is hit by a spell from a caster nobody sees.

## Log
- 2026-12-25: Found in the review of ETH-416. It predates that item.
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Nate approved **Option A**: gate `abilityUsed` and `abilityTriggered` on caster sight (`visible: false` whenever a monster caster is outside `partyVisible`), suppressing Codex discovery, cast log line, and map VFX rays/pulses/callouts while visible consequences (damage, status, ETH-441 `pulled`, `zoneCreated`) still report themselves.
- 2026-12-29: Done in PR [#472](https://github.com/nk3668/ethuathia/pull/472) (code commit `4b162c70`, into `m61-swarm-b`). `unseenCasts` 8/8 passed; full `npm run check` passed `typecheck`, `lint`, and 487/487 test files (6,651/6,651 tests) across reruns of 6 concurrent-load timeouts; T0 compare (20 seeds vs `origin/m61-swarm-b`) showed 0 metric delta and 0 spawn changes with 3/20 hash diffs (`2, 12, 20`) consistent with `track.codex` gating; manual browser check not run in headless CLI. Peer review owed (High). Side note (untouched): `src/sim/combat/strike.ts` (`attacked`/`missed`) remains ungated for unseen ranged strikes.
- 2026-12-29: The review of swarm B found that an unseen Grave cantor spending its last MP on Bone-knit still produced `monsterSpent`. Gate the notice on the same cast-time sight check as `abilityUsed`. Extended the real cast tests to cover hidden and visible spent notices.
- 2026-12-29: Codex reviewed #472 in the Swarm B review (#480). Sol fixed the hidden spent-heal notice. Codex verified the fix in [#481](https://github.com/nk3668/ethuathia/pull/481) on `011e164c` with 28 focused tests, a browser log check and 20 identical seed hashes. Cross-harness review of the follow-up remains on the milestone list.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#481](https://github.com/nk3668/ethuathia/pull/481)).
