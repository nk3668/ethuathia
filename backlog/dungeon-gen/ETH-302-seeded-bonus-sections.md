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
updated: 2026-12-22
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
- [ ] Add the section to the right of or below the finished floor, so main-floor tile positions, monsters and items are identical with and without it. Floors already built in an older save stay as they are.
- [ ] Section size grows with its floor: from about 32 to 44 tiles wide in the Old Delve to about 44 to 60 on the largest Underfold floors (sizes per type on the bonus sections page). Monster counts grow with the space.
- [ ] One section per floor. Floor 1 and mini-boss floors are used only when nothing else is left, and the Collapsed Survey is never on the last floor.
- [ ] Add the registry of section types and a `RunConfig` field listing the types the guild can open. Generation never reads that field. ETH-301 fills it and ETH-303 reads it.
- [ ] Placement runs over registered types only. No real type ships here, so normal runs have no sections yet. One test type covers the tests and forced smoke runs.
- [ ] Add the section last, after every floor plan and stratum boss hook in `planFloor`.
- [ ] Nothing reveals an unfound section: the snapshot and map keep the main floor's size until its gate is found. Add the two-seeds secrecy test (section present or not).

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 (M5.5 split). Depends on ETH-166, which implies every floor type and stratum is in.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: this item owns the section registry and the `RunConfig` field that ETH-301 and ETH-303 share, so those two can be built side by side in Wave 12. Planned for Wave 11 with ETH-300.
