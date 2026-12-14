---
id: ETH-277
title: "Fix sleeper wake/noise on thrown flasks and exclude sleepers from awake monster supports"
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4.1
epic: bestiary
size: M
depends_on: [ETH-042, ETH-097, ETH-237]
created: 2026-12-13
updated: 2026-12-14
---

## Summary
Wake and alert sleepers hit by thrown flasks, and stop awake monster supports from buffing or hiding behind sleeping allies.

## Why
Two cross-system sleeper bugs bypass `ETH-097` stealth/wake rules: (1) `THROW_ACTION.execute` (`src/sim/combat/throw.ts:62-81`) runs flask effects (`Thunderpod`, `Hobbling tar`) on a visible sleeping monster without calling `alertMonsterOnDamage` or `makeNoise`, leaving the target and its room group asleep with zero alert; and (2) `isAlly` and `visibleAllies` (`src/sim/combat/roles.ts:34-75`) include sleeping monsters, so awake supports (`Vigil lector`, `Moss tender`, etc.) cast wards/spurs onto sleepers adjacent to adventurers and `ACT_HANG_BACK` treats sleepers as front-liners.

## Acceptance criteria
- [x] Call `alertMonsterOnDamage` when hostile thrown flask effects land (matching `ETH-261` effect-landing rules) and emit `makeNoise` in `THROW_ACTION.execute`.
- [x] Exclude sleeping monsters (`monster?.asleep === true`) from `visibleAllies` / monster support targeting and `ACT_HANG_BACK` ally selection.
- [x] Cover both interactions with deterministic fixed-seed sleeper tests.

## Notes
Source: PR #204 (`ETH-042`), PR #214 (`ETH-237`), and PR #220 (`ETH-097`), findings `S7-01` (merged with `S6-04`) and `S8-02`.
- Files: `src/sim/combat/throw.ts:54-81`, `src/content/kitItems.ts:33-65`, `src/sim/combat/roles.ts:34-75, 237-299`, `src/sim/combat/roleSpells.ts:93-114`, `src/sim/abilities/targets.ts:178-228`, `src/sim/abilities/useWhen.ts:141-144`, `src/sim/combat/sleep.ts:81-91, 114-130`.

## Approved spec

### Thrown flasks

- A successful manual throw of Thunderpod or Hobbling tar at a visible sleeper applies the normal status. When the harmful status lands, wake the sleeper and its same-floor group immediately and alert them to the thrower through `alertMonsterOnDamage`. A shortened application or refresh counts as landing. A fully resisted or blocked status contributes no direct wake or alert. A landed hostile effect on an already awake monster still alerts its group.
- On every executed throw, run one noise check from the captured impact tile after resolving effects and the direct wake. A blocked or resisted effect can still wake sleepers through noise. Use the existing same-floor eight-tile radius, 25% chance, entity order and group skipping. Draw no combat RNG for noise when no eligible sleeper is present. A rejected throw spends no item and emits no noise.
- Reuse the effect interpreter's application result for harmful statuses, as in ETH-261. Reuse the existing damage-cause wake event for a landed effect and the noise-cause event for a noise wake. Preserve the existing sighting rule for wake events. Keep the normal throw event, range, potency, inventory and turn cost. Manual aiming remains available for visible sleepers. Automatic throws still choose awake targets.

### Monster support

- Sleeping monsters are ineligible as allies for support decisions and allied ability resolution. Apply the sleep check consistently to visible candidates, direct ally target validation, and area or splash support selection that uses the shared ally query. This covers Vigil lector wards, Moss tender spurs and healing, and the ally counts used by those decisions. When a monster wakes, it can receive support again under the usual sight, range and ability rules.
- `act.hang_back` can select an awake visible ally as its front. With only sleeping allies visible, use the monster's existing behavior for having no visible ally. Preserve the usual choice among awake allies, party Healer behavior, hostile area effects and sleeper proximity or attack rules.

### Affected systems and saves

Update `THROW_ACTION.execute` and the shared support ally eligibility used by roles and the ability engine. Existing sleep flags, action requests, wake events and log rendering cover the change. No save or state version bump, migration, UI controls or balance tuning is needed.

### Verification

- On a fixed-seed map, execute each flask through the throw action against a visible sleeper, with proximity excluded and noise unable to account for the direct wake. Verify status, one flask consumed, one direct wake event for the group, sleep rule removal, and alerts to the thrower even for a packmate beyond noise range. Cover shortened or refreshed application and an awake hostile target.
- Throw a Thunderpod at a Steadied sleeper with a seed that fails the noise roll and verify it stays asleep and unalerted. With a seed that succeeds, verify a noise-cause wake. Test an independent sleeper within the impact radius, one outside it, and one on another floor. Verify exact combat RNG advancement, including the no-eligible-sleeper and rejected-throw cases, and suppress wake events for an unsighted group.
- On a fixed-seed map with an awake support and a visible adventurer adjacent to a sleeper, check Vigil lector ward and Moss tender spur selection, direct cast validation and the hurt-ally query. Include an equally eligible awake ally and confirm the sleeper becomes eligible after waking. Check the hang-back decision with a sleeping front candidate alone and with an awake alternative, including movement toward the awake ally when it is outside support range. Retain party Healer coverage.
- Run focused sim tests, `npm run check`, a paired 20-seed identity comparison with sleep disabled, and a short sleep-enabled smoke run. Wake and support behavior can change enabled seed outcomes. Extended 200-seed runs remain on hold.

### Decisions and alternatives

1. **Direct wake and blocked throws.** (a) Wake on a landed harmful effect and give every resolved throw an independent noise check. (b) Treat every impact as a guaranteed direct wake, including blocked effects. (c) Give only landed throws a noise check. **Recommend (a).** ETH-261 distinguishes a landed effect from resistance, and ETH-258 treats combat noise independently of effect success.
2. **Noise origin.** (a) The impact tile. (b) The thrower's tile. (c) Both tiles. **Recommend (a).** It follows targeted casts and strikes and gives each eligible sleeper a single roll around the impact.
3. **Support eligibility.** (a) Apply one awake-ally check to candidate selection and allied cast validation and resolution. (b) Filter tactical suggestions only and allow explicit or area support to reach sleepers. **Recommend (a).** A single rule keeps support decisions and execution in agreement.
4. **Hang back without an awake front.** (a) Use the existing no-visible-ally behavior, holding away from a visible foe under the current rules. (b) Let the rule fall through to wander whenever no awake ally is visible. **Recommend (a).** A sleeper stops influencing movement, and a lone support keeps its established behavior.

Optional thematic additions are outside this spec.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed M5.4.1 Wave 6 (ETH-265 and ETH-277) on m541-eth-277 in .claude/worktrees/m541-eth-277 from m541 at fb4443b. Nate authorized specs while Wave 5 remains open. Recheck after Wave 5 merges and wait for spec approval before implementation.
- 2026-12-13: Drafted the Wave 6 spec and recommendations for Nate. Approval is pending.
- 2026-12-13: Nate approved the spec and both Wave 6 tickets' recommendations. Use option A for all four decisions. A landed harmful status wakes and alerts the group. Each executed throw makes one noise check at impact, including on resistance. Only awake allies qualify for monster support selection and resolution. Hang Back uses its existing fallback without a visible awake ally. PR #248 leaves these rules unchanged. Rechecked m541 at 8ca3d22. Recheck again after Wave 5 PR #249 merges before implementing.
- 2026-12-13: Nate clarified that only an actual dependency on the preceding wave warrants a callout. This item has none. Started implementation and rechecked the approved behavior after integrating m541 at 1224649. No spec or save format changes were needed.
- 2026-12-13: Fixed-seed tests cover both flasks, shortened refreshes, blocked effects, exact RNG use, impact radius, floor isolation, unseen wakes, support casting, area support, healing, movement, and eligibility after waking. Full npm run check passed on m541 at 1224649 with the item changes (3254 tests). The 20-seed comparison against 1224649 matched all 20 state hashes with DEFAULT_SLEEP_CHANCE set to zero in isolated copies of both versions. The enabled smoke run on the earlier 8ca3d22 base had 20 victories and no deaths (Sleep enabled with three adventurers). Extended 200-seed runs remain on hold.
- 2026-12-13: Opened [PR #252](https://github.com/nk3668/ethuathia/pull/252) against m541 for independent review.
- 2026-12-13: Self-reviewed the published diff at 644c5ed against m541 (1224649). Checked effect landing, noise order and radius, sighting secrecy, RNG advancement, and awake-only support targeting and movement against the approved criteria. No actionable findings, review comments or CI results. The full checks and seed results above cover the published code. Independent review pending.
- 2026-12-14: Independent review of c099253 on [PR #252](https://github.com/nk3668/ethuathia/pull/252) found no blockers. Updated the architecture guide and noise comment. Added fixed-seed coverage for distant group alerts from awake targets and exact stun avoidance followed by successful and failed noise rolls. All 40 focused tests passed. Full npm run check passed (3257 tests). Review changes leave simulation behavior unchanged, so the 20-seed results above still apply. Extended 200-seed runs remain deferred. Closing ETH-277 into m541. Wave 7 is ETH-274 and ETH-270.
