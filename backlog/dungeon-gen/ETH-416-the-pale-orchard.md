---
id: ETH-416
title: Add the Pale Orchard, an alternate stratum for the Petrified Grove
type: content
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-298, ETH-413, ETH-415]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Build the Pale Orchard: a stratum in the Underfold that forks beside the Petrified Grove, with a new family (Duskwings) and a new mini-boss (The Orchard Queen).

## Why
Each fork needs a second stratum. See `docs/design/m57-route-forks.html`, "Three new strata".

## Acceptance criteria
- [ ] The stratum covers floors 13–15 to 15–17 (Danger 16–20) on the Stonewild Caverns floor type, at the rolled length of the stratum it replaces.
- [ ] New family Duskwings: Ashwing cloud, Silkbinder, Husk nurse and Orchard drover. Stats and abilities agreed with Nate in the spec.
- [ ] The Orchard Queen guards the last floor. Sapfeeders and Deepkin also live here.
- [ ] It pays what the stratum it replaces pays: 6 Chart Fragments on arrival, and the same Lost Chart on its mini-boss.
- [ ] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [ ] Turns on both Underfold forks in live runs, and gives the Rime Larders the same Lost Chart as the Ash Kilns in the same change (validation needs the two paired first).
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
- 2026-12-24: From ETH-297: see the Lost Chart note in the ETH-415 Log. If agreed, this item adds the Rime Larders’ Lost Chart when it turns on the forks.
- 2026-12-24: Nate agreed: this item adds the Rime Larders’ Lost Chart. Criterion updated.
