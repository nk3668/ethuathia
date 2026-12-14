---
id: ETH-302
title: Expand selected floors with seeded bonus sections
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-293, ETH-166]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Expand selected floors with seeded bonus sections.

## Why
Let players find sealed destinations before they can buy access.

## Acceptance criteria
- [ ] Generate full extensions independently of owned charts in both dungeons. Preserve main routes, objectives, ordinary encounters and loot. Reuse the same section plan on return.
- [ ] During development place one of every type per dungeon on randomly selected floors. Use distinct strata where possible. Enforce the dungeon-wide cap of one per type in every mode.
- [ ] Provide tunable chances for normal play and a deterministic way to force every type for tests. Verify zero, partial and full placement without duplicates.
- [ ] Test locked boundaries, expanded floor sizes, reachable entrances and reproducibility across chart ownership.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 (M5.5 split). Depends on ETH-166, which implies every floor type and stratum is in.
