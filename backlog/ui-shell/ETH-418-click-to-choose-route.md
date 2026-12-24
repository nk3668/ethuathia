---
id: ETH-418
title: Click a sign to send the party down that route
type: feature
status: idea
priority: P2
milestone: M5.7
epic: ui-shell
size: S
depends_on: [ETH-298, ETH-413]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Let the player order the party down one staircase of a fork by clicking its sign.

## Why
Nate asked for live steering in M5.7 beside route preferences and possession (2026-12-24).

## Acceptance criteria
- [ ] Once the party knows a fork’s stairs, clicking a sign sends the party to that staircase. The latest click counts until someone goes down.
- [ ] The order outranks the route preference and the stance. A possessed member who takes a staircase still settles it.
- [ ] It is a sim command: deterministic, validated, saved with the run and covered in `determinism.test.ts`. An order for a collapsed staircase, or while heading out, is refused with a reason.
- [ ] It only picks the route. The party still finishes the floor, fights, heals and gathers as before.
- [ ] The run never waits for a click. The order doesn’t carry over to an auto-restart.
- [ ] Keyboard access, a tooltip, a visible mark on the ordered staircase, a trace reason and a log message.
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Notes
Separate from ETH-226 (M6), which covers prompts that ask the player. This one never asks.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
