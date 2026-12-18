---
id: ETH-334
title: Preserve dropped AI goals when baseline rules change between saves
type: bug
status: done
assignee: codex
priority: P1
milestone: M5.5.1
epic: adventurer-ai
size: M
depends_on: [ETH-323, ETH-322]
created: 2026-12-17
updated: 2026-12-18
---

## Summary
Loading an older run can suppress an unrelated rule for up to 20 turns. Resolve saved goals by their meaning when the baseline changes.

## Why
`src/sim/ai/engine.ts:106–117,278–280,332–340` adds the floor net and zone hunt to the baseline. `isDropped` compares only the set and numeric index. A serialization probe retained an old `act.leave_zone` reference at index 12, which now names `act.flee`.

## Acceptance criteria
- [x] Resume fixtures from before the zone hunt and before the floor net with an active dropped goal. Never skip a different action because its index moved.
- [x] Check the prior intent that stuck detection can turn into a drop, and the extra Rally rule. Preserve unambiguous active drops and define a safe fallback for stale ones.
- [x] Cover a current save round trip and deterministic continuation. Include migration and invariants if the state format changes.

## Notes
Use the stored action as a cross-check. Preserve references for player choices, tactics and monster rules. The two insertions shipped without distinct state versions, so a single global index offset would also change current saves.

## Approved spec

### Behavior and scope

When a supported run save is loaded, restore the meaning of baseline rule references in both `AiMemory.dropped` and `AiMemory.intent`. The adventurer continues to avoid the original dropped goal until the original expiry turn. A prior intent that reaches the stuck threshold after loading must also drop the correct rule. Keep the current rule ordering, conditions, actions, RNG streams and normal decision policy.

`RuleRef` stores a set and index, while `DroppedGoal` and `Intent` already store the rule action ID. ETH-323 inserted `act.hunt_zone_owner` immediately after `act.attack_adjacent`. ETH-322 later inserted `act.floor_net` immediately before `act.flee`. Neither incremented run state version 58. The merge parents of #280 (`1816f70^1`) and #283 (`90c8cc2^1`) confirm that order. The Rally formation's single `act.rally` row always uses the baseline list's length as its index, even though its evaluation slot is after adjacent attacks.

### Resolution and edge cases

- At the common `deserialize` boundary in `src/sim/serialize.ts`, after existing migrations and state/RNG validation, normalize baseline references on adventurers with AI memory. Keep the rule resolver alongside the baseline definition in `src/sim/ai/engine.ts` (or a focused module shared with it) and reuse the current rule objects rather than copying action/condition definitions.
- First check whether the index identifies a current baseline row (including the Rally sentinel) with the stored action ID. If it does, preserve the reference and memory exactly. Rally is recognized even if the formation has since changed.
- Otherwise reconstruct two historical layouts using the current rule objects with the two insertion rows omitted (pre-zone-hunt) or with only the floor-net row omitted (pre-floor-net). For each layout, check its indexed row, including its own Rally sentinel, against the stored action ID. Translate matches to the corresponding current row and deduplicate by current index. Remap only when the candidate set contains exactly one distinct current index. This approach handles repeated action IDs such as `act.gather`, `act.descend`, `act.rest`, `act.retreat_run` and `act.wait` using their actual historical slots and avoids guessing from a global action search or translated intent text.
- If the reference cannot be resolved, clear that dropped goal or prior intent. Reset the progress count (`still`) and wait count (`waited`), and clear `waitingFor` when discarding a stale intent so it cannot create a fresh incorrect drop or retain an obsolete blocker. Preserve progress marks and independent threat/floor/zone/Rally memory. Preserve all other fields on a successfully remapped entry, including `backedOff`, expiry, position, detail, idle flag, goal and original progress counters. A valid expired drop is retained for the ordinary engine expiry check. It does not suppress a rule.
- Leave `own`, `status` and `player` references untouched, including tactic options and monster rules. No changes to historical trace events or live rules. Normalize before an offline or resumed tick, so `checkProgress` and `isDropped` both see the repaired identity.

### Save and implementation choices

Recommend keeping `STATE_VERSION` 58. The existing serialized shapes carry enough evidence for the three supported layouts. A bump plus migration alone cannot distinguish those layouts because all were version 58. Adding durable explicit IDs to all baseline rules would make future insertions easier but would change the current format and requires broader migration and trace work. That can be a separate follow-up if needed. Document the compatibility resolver beside the baseline list and use a focused invariant for baseline references after normalization, restricted to adventurer baseline references.

There is an inherent ambiguity when an old row's action ID matches a different current row at the same numeric index, or different old layouts identify distinct rows with the same action. Options are to prefer the valid current pair (recommended, required for unchanged current round trips), always clear ambiguous pairs (loses legitimate current memory), or introduce new layout metadata (helps future saves only). Preserve current exact matches and clear only unresolved mismatches. The saved data cannot distinguish colliding pairs retrospectively.

### Verification

- Add serialization regressions based on fixed historical indices from both merge parents, including the reported old `act.leave_zone` at index 12 now naming `act.flee`. Load active drops and prove the expected suppression through the normal decision path without suppressing another action. Cover an unchanged prefix row, shifted suffix rows, repeated-action rows, distinct old Rally sentinel indices and invalid/unknown references.
- Cover both active drop and prior intent independently and together, with a prior intent just below the stuck threshold that subsequently drops the correct rule. Check the fallback clears stale state and preserves unrelated memory. Verify expiry and `backedOff` retain their original semantics.
- Check matching current drops and intents (including duplicate action IDs and Rally) survive a serialize/deserialize round trip with identical state text/hash. Exercise a seeded continuation against an uninterrupted current run. Check own/player/status/monster references are unchanged. Confirm loaded state invariants and deterministic repeated loading of historical fixtures.
- Run `npm run check` and `npm run sim -- --seeds 20 --compare 3336b73` with zero fresh-run hash differences. Keep extended 200-seed runs on hold. High independent peer-review priority because both AI decisions and save restoration are involved.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#280](https://github.com/nk3668/ethuathia/pull/280), [#283](https://github.com/nk3668/ethuathia/pull/283).
- 2026-12-18: Nate assigned M5.5.1 Wave 1 (ETH-338 and ETH-334) to Codex on `m551-wave-1` from main at `46dc595`. Dependencies ETH-323 and ETH-322 are done. Claimed `eth-334-saved-baseline-rule-identity` in `.claude/worktrees/eth-334` for GPT-6.2 Sol. High peer priority for AI and save compatibility. Spec pending Nate’s approval. Target the wave branch and hold integration into main until ETH-166 lands.
- 2026-12-18: Drafted compatibility spec for both archived layouts and Rally, retaining version 58 and current valid references. Awaiting Nate's decision before implementation.
- 2026-12-18: Nate approved the proposed spec. Implementation authorized.
- 2026-12-18: Implemented load-time baseline reference normalization and an adventurer baseline memory invariant. Added 15 regression cases covering historical layouts, Rally, old leave-zone references versus flee, actual exploration suppression and expiry, stuck detection, ambiguous/stale references, current round trips and continuation, and untouched other reference sets. Targeted tests passed; final typecheck and lint passed. The 20-seed comparison against 3336b73 produced identical hashes for all 20 (19 victories, 1 wipe, no turn caps), after rerunning outside the sandbox to resolve Node's user lookup failure. Extended simulations remain deferred.
- 2026-12-18: Full check initially passed typecheck/lint and 3,780 tests, with two parallel harness tests failing due to the sandbox's Node uv_os_get_passwd ENOMEM. Full check rerun outside the sandbox passed typecheck, lint and all 3,782 tests across 304 files. Ready for PR and independent review.
- 2026-12-18: Opened [#301](https://github.com/nk3668/ethuathia/pull/301) against `m551-wave-1`. Codex reviewed `1f4c49b` against `3336b73` for save recovery, ambiguous references, replay and expiry. No actionable findings. GitHub showed no comments, review threads or CI checks. High priority for independent review before merge. The wave stays off main until ETH-166 lands.
- 2026-12-18: Nate waived independent review and directed merge after Codex review for [#301](https://github.com/nk3668/ethuathia/pull/301) and promotion of the verified wave before ETH-166. Verified the tested implementation is unchanged at `449993a` and all criteria are met. M5.5.1 Wave 1 targets `m551-wave-1`. Leave Wave 2 (ETH-332 and ETH-333) unclaimed until a fresh session. Extended 200-seed runs remain on hold.
- 2026-12-18: Final check passed (3,782 tests). [#301](https://github.com/nk3668/ethuathia/pull/301) merged at `adf9b55`. Verified the merged records and removed both clean item worktrees. Wave 1 is complete. Wave 2 remains unclaimed.
