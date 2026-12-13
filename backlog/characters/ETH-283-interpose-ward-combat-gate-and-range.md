---
id: ETH-283
title: "Gate Runeward Interpose Ward on active combat and align Guarded range"
type: bug
status: idea
priority: P2
milestone: later
epic: characters
size: S
depends_on: [ETH-221]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Require an active fight in Interpose Ward's useWhen conditions and align its Guarded application with distance <= 1 interception.

## Why
`ABILITY_RUNEWARD_INTERPOSE_WARD` (`src/content/runewardAbilities.ts:26-48`) checks `hpBelow` + `lacksStatus` with no combat/threat clause (contradicting `docs/design/m4-classes.html:628`), firing out of combat to waste 4 MP and a 16-turn cooldown. It also casts at `range: 2`, whereas `strike()` (`src/sim/combat/strike.ts:92-101`) only intercepts `status.guarded` blows when `distance(guard.pos, target.pos) <= 1`.

## Acceptance criteria
- [ ] Gate `ABILITY_RUNEWARD_INTERPOSE_WARD.useWhen` on active combat/threat (`allyBeingHit` / `engaged` + `foesInSight`).
- [ ] Align `Interpose Ward`'s `Guarded` cast trigger/range with `distance <= 1` blow interception and add AI decision tests.

## Notes
Source: PR #184 (`ETH-221`, finding `S3-02`).
- Files: `src/content/runewardAbilities.ts:26-48`, `src/sim/combat/strike.ts:92-101`, `docs/design/m4-classes.html:628`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
