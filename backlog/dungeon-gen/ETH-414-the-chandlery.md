---
id: ETH-414
title: Add the Chandlery, an alternate stratum for the Lampless Galleries
type: content
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-297]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Build the Chandlery: a stratum in the Old Delve that forks beside the Lampless Galleries, with a new family (Wickfolk) and a new mini-boss (The Last Chandler).

## Why
Each fork needs a second stratum. See `docs/design/m57-route-forks.html`, "Three new strata".

## Acceptance criteria
- [ ] The stratum covers floors 4–5 to 6–8 (Danger 4–8) on the Hewn Halls floor type, at the rolled length of the stratum it replaces.
- [ ] New family Wickfolk: Taper, Tallowman, Snuffer and Dipper. Stats and abilities agreed with Nate in the spec.
- [ ] The Last Chandler guards the last floor. Vermin and Tunnel beasts also live here.
- [ ] It pays what the stratum it replaces pays: no arrival Fragments and no Lost Chart.
- [ ] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [ ] Not reachable in live runs until ETH-298 turns on the Old Delve fork.
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 2.
