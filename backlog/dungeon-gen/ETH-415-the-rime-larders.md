---
id: ETH-415
title: Add the Rime Larders, an alternate stratum for the Ash Kilns
type: content
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-297, ETH-413]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Build the Rime Larders: a stratum in the Underfold that forks beside the Ash Kilns, with a new family (Larderkin) and a new mini-boss (The Provisioner).

## Why
Each fork needs a second stratum. See `docs/design/m57-route-forks.html`, "Three new strata".

## Acceptance criteria
- [ ] The stratum covers floors 7–8 to 9–11 (Danger 10–14) on the Cellblock Fortress floor type, at the rolled length of the stratum it replaces.
- [ ] New family Larderkin: Hookhand, Curing hound, Brinewife and Hanging side. Stats and abilities agreed with Nate in the spec.
- [ ] The Provisioner guards the last floor. Saltbound and Giants also live here.
- [ ] It pays what the stratum it replaces pays: no arrival Fragments. ETH-416 adds its Lost Chart, the same one as the Ash Kilns, when it turns on the fork.
- [ ] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [ ] Not reachable in live runs until ETH-416 turns on the Underfold forks.
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 3.
- 2026-12-24: From ETH-297: content validation lets two strata carry one Lost Chart only once a dungeon pairs them as alternates, which ETH-416 does. Proposal, to settle in the spec: leave the chart out here and let ETH-416 add it.
- 2026-12-24: Nate agreed: ETH-416 adds the Lost Chart, not this item. Criterion updated.
