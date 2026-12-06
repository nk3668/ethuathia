---
id: ETH-200
title: "Vanguard talent trees: Bulwark, Warlord and Breaker"
type: content
status: pending-review
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-209, ETH-217, ETH-218, ETH-219]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-06
---

## Summary
The Vanguard's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Bulwark:** tanking: taunt, shield wall, guard an ally
- **Warlord:** party shouts and buffs
- **Breaker:** damage and control: shield-bash stun, armor-breaking debuff

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- The ETH-088 spec uses this item's draft as its sample class.
- Balance waits for the M4 capstone (ETH-146).
- **Owner: Gemini** (Nate, 2026-12-05), its second M4 item after ETH-209. Gemini writes the implementation spec for Nate, then builds.
- **Uses the shared mechanics from ETH-218** (design page, "New mechanics"): the **conditional modifier** (Bully, Ringing Blows), the **self would-fall trigger** (Unyielding) and the **kill hook that cuts cooldowns** (Breaker's Rhythm). They were first planned here and moved to ETH-218 so the tree items can run side by side (Nate, 2026-12-05).
- Banner of the Guild needs ground zones (ETH-209).
- ETH-217 lands first: it removes the class default builds and replaces `vanguardSampleTalents.ts`, the file this item rewrites. Its `--talents random:40` flag is the smoke run below.

## Seams
- `src/content/vanguardSampleTalents.ts` and `vanguardSampleAbilities.ts` are replaced by the real trees; keep ETH-217's random-build tests and the ETH-088 engine tests green.
- `src/content/registries.ts` and `src/content/index.ts`: one import line each, and other tree items add theirs at the same time. Merge main before the PR.
- Banner of the Guild uses ETH-209's zone effect kind as built; don't add a second zone path.
- Last Bastion catches any lethal damage, damage-over-time ticks included (Nate, 2026-12-04).

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. This item builds the single conditional modifier. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the shared mechanics moved to ETH-218, and this item went to Gemini after ETH-209. Now depends on ETH-217 and ETH-218.
- 2026-12-05: Now also depends on ETH-219 (ground zone follow-ups from the ETH-209 review), which Banner of the Guild needs: faster tile targeting and calm adventurers not walking into the banner.
- 2026-12-06: Implemented the 3 Vanguard talent trees (`Bulwark`, `Warlord`, `Breaker`: 38 nodes, 79 spendable points) and 13 abilities in `src/content/vanguardTalents.ts` and `src/content/vanguardAbilities.ts`, replacing `vanguardSample*`, plus supporting mechanics (`healingReceived`, `scope: 'allies'`, `allySplashRadius`/`allySplashPct`, conditional `statusResist`, intercept-only trigger validation, Codex wording). Verified `npm run check` (186 files, 2332 tests), `npm run validate:content`, `npm run build`, 20-seed `--compare origin/main` T0 identity check (0 deltas, 20/20 matching hashes), and 20-seed `--talents random:40` solo (90% win) and 3-party (100% win) smoke runs. Moved to `pending-review`.
- 2026-12-06: Merged `origin/main` (including ETH-219) and addressed all PR #181 review feedback: replaced `statusResist` conditional-modifier special-case with general `statusMod` talent grant (`self | party | foes`) used by Iron Discipline, Warlord's Presence, and Shieldbreaker; added `statusPermanent` + `statusMaxStacks` (`STATE_VERSION` 49) for real permanent/stacking Shatter Exposed; added `fromAbility` effect modifier inheritance for Last Bastion's Shield Wall; extended Bully & Ringing Blows conditional entries to Vanguard strike abilities; set Taunt `abilityTags` to `['control']`; added 5 new `Clause` kinds matching `docs/design/m4-classes.html` literally for Battle Orders, Crushing Blow, Guardian, and Sunder.

## Spec (as built)
Engine mechanics added or extended for `ETH-200` (and reusable by `ETH-201`–`ETH-204`):
- **Stat `healingReceived` + talent `scope: 'allies'`** (`Campaigner`): flat stat (`add` only) added to every non-zero `heal` effect targeting the actor in `runEffect` (`src/sim/stats/effects.ts`). *Note for Nate to confirm:* because Regenerating (`status.regenerating`) and healing zones execute via `{ kind: 'heal' }` per tick, `healingReceived` adds per heal tick as well as per direct heal cast/potion. `BundleGrant.scope` gained `'allies'` alongside `'self'` and `'party'`, applying only to other living party members (`ally.id !== entity.id`).
- **Self-heal splash (`allySplashRadius` / `allySplashPct`)** (`Shared Wind`): on `AbilityModGrant`, when a self-targeted `heal` ability resolves (`runCast`), also heals living visible allies within `allySplashRadius` tiles for `Math.max(1, Math.round(amount * pct / 100))`.
- **Status-gated modifier grant (`kind: 'statusMod'`)** (`Iron Discipline`, `Warlord's Presence`, `Shieldbreaker`): a talent grant `{ kind: 'statusMod', status, scope: 'self' | 'party' | 'foes', modifiers }` evaluated in `SOURCE_TALENTS` (`src/sim/stats/talents.ts`) whenever the target entity currently has `status` (matching `'self'`, living party members for `'party'`, or non-party/non-neutral actors for `'foes'`). Only allowed on passive/upgrade nodes (`src/content/talentChecks.ts`). Replaces any conditional-stat hack so status-gated bonuses affect plain blows, shots, and ability strikes uniformly through `statValue`.
- **Permanent & multi-stack status upgrades (`statusPermanent`, `statusMaxStacks`)** (`Shatter`, `STATE_VERSION` 49): `applyStatus` accepts trailing `{ permanent?: true; maxStacks?: number }`. Permanent statuses skip `resistedTurns` shortening, keep `permanent: true` on `ActiveStatus` and `statusApplied`, never decrement `remaining` in `tickStatuses`, and render in UI/Codex/log text as `"until death"` / `∞`. `maxStacks` (2..5) enables independent stacking up to `maxStacks`, and `lacksStatus` in `useWhen.ts` checks count `< res.statusMaxStacks ?? 1`.
- **Effect ability inheritance (`AbilityEffect.fromAbility`)** (`Last Bastion`): lets one ability's effect entry resolve its `AbilityModGrant` bonuses from another named ability (so `Last Bastion`'s self-Fortified scales potency and turns with `Bastion`).
- **Five new `useWhen` clauses** (`src/content/abilities.ts`, `src/sim/abilities/useWhen.ts`, also registered in `canEverPassUseWhen`):
  - `allyBeingHit` (`percent?`, `atLeast?`): adjacent ally below `percent`% HP currently has a visible foe adjacent or intending `act.attack_adjacent` at it (`Guardian`).
  - `fightingFoeBelow` (`percent`, `atLeast?`): ally has a visible foe below `percent`% HP adjacent or targeted by `act.attack_adjacent`/`act.shoot_ranged` (`Battle Orders`).
  - `isHealerWithAllyBelow` (`percent`, `atLeast?`): ally plays a healer role (`act.tend_ally`) or knows an ally-targeting `'heal'` ability while any party member on the floor is below `percent`% HP (`Battle Orders`).
  - `survivesNormalBlow` (`atLeast?`): target HP exceeds expected post-armor plain melee blow damage (`BASE_BLOW` midpoint + attacker `damage` + conditional damage bonus) (`Crushing Blow`).
  - `isStrongestAdjacent` (`atLeast?`): target is adjacent (`distance === 1`) and ties the highest HP among adjacent foes (`Sunder`).
