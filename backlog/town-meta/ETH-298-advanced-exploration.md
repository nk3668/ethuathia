---
id: ETH-298
title: Add route preferences and stance choices at forks
type: feature
status: idea
priority: P2
milestone: M5.7
epic: town-meta
size: M
depends_on: [ETH-297, ETH-413, ETH-414]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Let the stance or a route preference from Prepare decide the way at a fork.

## Why
Let players plan a route in town and understand the party's choice. The approved design is `docs/design/m57-route-forks.html` (ETH-377), "How the party chooses".

## Acceptance criteria
- [ ] With no preference, the lead's stance decides, as in the page's table. Steady takes the usual stratum.
- [ ] One route preference on Prepare: follow the stance (the default), always the usual stratum, always the alternate, or favor one route type. If the favored type isn't offered, the stance decides.
- [ ] The choice uses only what the signs say. The trace and log give the reason. Idle play never waits, and auto-restart and Rematch keep the preference.
- [ ] Two different preferences on the same seed take different routes.
- [ ] Decide in the spec whether Reach entry gets a per-type override too (open since ETH-293).
- [ ] The Codex and Prepare show an alternate stratum beside the one it replaces, once discovered (moved from ETH-297).
- [ ] Turns on the Old Delve fork in live runs. T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Peer review: High (AI and saves). Scouting is ETH-417 and click-to-choose is ETH-418.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: whether section entry gets a per-type override is now decided here.
- 2026-12-22: Moved to M5.7 (Nate) with ETH-297.
- 2026-12-24: Rewritten to the design Nate approved in ETH-377. Scouting split off as ETH-417. Wave 3.
- 2026-12-24: Takes over showing alternates in the Codex and on Prepare from ETH-297 (Nate). It also replaces the `RunConfig.forkRoute` stand-in from ETH-297.
