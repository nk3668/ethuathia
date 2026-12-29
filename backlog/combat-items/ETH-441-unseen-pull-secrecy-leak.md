---
id: ETH-441
title: Gate pulled event and combat log on party visibility
type: bug
status: pending-review
priority: P1
milestone: M6.1
epic: combat-items
size: S
depends_on: [ETH-415]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Stop `pulled` events and combat log lines from revealing an unseen puller's monster identity, elite title, or Codex link.

## Why
Unlike `hatch.ts:70-81`, `EFFECT_PULL` in `src/sim/abilities/pull.ts:40-43` never checks `partyVisible` for `origin` or `target` and unconditionally emits `byDef` and `namesOf(target, origin)`. `COMBAT_LOG_TEXT.pulled` in `src/ui/shell/logText/combat.ts:388-396` unconditionally renders a `{ ref: e.byDef }` Codex link (reproduced with a Snuffed hero pulled by an unseen Hookhand). It also hardcodes `"The hook of"` on 0-tile pulls and is missing from the §11.6 non-spoiling log sweep in `test/ui/logText.test.ts`.

## Acceptance criteria
- [ ] Check `partyVisible` for puller (`origin`) and target in `src/sim/abilities/pull.ts`: omit `byDef` and elite/template `names` when `origin` is outside party sight, and mark visibility so out-of-sight pulls between non-party actors do not log.
- [ ] Update `COMBAT_LOG_TEXT.pulled` in `src/ui/shell/logText/combat.ts` to handle omitted `byDef` without emitting a Codex link (neutral wording such as `"something in the dark"`), and stop hardcoding `"The hook of"` for generic 0-tile pulls.
- [ ] Add `pulled` to the §11.6 non-spoiling log sweep in `test/ui/logText.test.ts` and add a sim/log regression test with a Snuffed hero pulled by an unseen Hookhand.

## Notes
Distinct from [ETH-422](../codex-tooltips/ETH-422-unseen-casts-fill-the-codex.md), which covers `discoveries.abilityUsed` / `abilityTriggered` unlocking ability Codex entries on unseen casts.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #407 / #409, ETH-415).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Built on branch `eth-441-unseen-pull-secrecy` in worktree `.claude/worktrees/eth-441` (base `m61-swarm-a` @ `e4479f58`); pending PR link and peer review (High: hidden state).
