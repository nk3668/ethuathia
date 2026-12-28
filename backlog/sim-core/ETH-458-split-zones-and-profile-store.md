---
id: ETH-458
title: Proactively split zones.ts and profileStore.ts before hitting the 600-line cap
type: chore
status: idea
priority: P3
milestone: later
epic: sim-core
size: M
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Split `src/sim/combat/zones.ts` and `src/ui/stores/profileStore.ts` into smaller focused modules before they breach the 600-code-line ESLint cap.

## Why
At `84a3257b`, `src/sim/combat/zones.ts` stood at **586 / 600 code lines** (697 total — 14 code lines below the ESLint warning cap) and `src/ui/stores/profileStore.ts` jumped +210 lines in PR #398 (ETH-309) to **408 code lines** (566 total, past the ~400-line watch threshold in `CLAUDE.md` §9). Splitting them on green in their own refactor commit avoids mid-feature churn.

## Acceptance criteria
- [ ] Split `src/sim/combat/zones.ts` into focused pure modules (e.g., zone queries/targeting vs lifecycle/pulsing) with no behavior change.
- [ ] Split `src/ui/stores/profileStore.ts` into focused helper/write-queue modules with no behavior change.
- [ ] `npm run check` passes with 0 ESLint warnings and identical 20-seed T0 hashes.

## Notes
Refactor only on green, in its own commit (`docs/ARCHITECTURE.md` §10.1). Similar in spirit to [ETH-375](../combat-items/ETH-375-split-equipment-module.md).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #398 and cross-PR growth).
