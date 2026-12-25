---
id: ETH-418
title: Click a sign to send the party down that route
type: feature
status: in-progress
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
- [ ] Once a fork’s signs are read, clicking a sign sends the party to that staircase. The latest click counts until someone goes down.
- [ ] The order outranks the route preference and the stance. A possessed member who takes a staircase still settles it.
- [ ] It is a sim command: deterministic, validated, saved with the run and covered in `determinism.test.ts`. An order for a collapsed staircase, or while heading out, is refused with a reason.
- [ ] It only picks the route. The party still finishes the floor, fights, heals and gathers as before.
- [ ] The run never waits for a click. The order doesn’t carry over to an auto-restart.
- [ ] Keyboard access, a tooltip, a visible mark on the ordered staircase, a trace reason and a log message.
- [ ] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### Outline
- **Adds:** a route order. The player picks one staircase of a fork, and the party takes it.
- **Main parts:** the order as a sim command, a click on the sign, a small strip over the map, and a mark on the ordered staircase.
- **The player sees:** on a fork floor whose signs are read, two buttons over the map, one for each staircase. The run never waits for an answer.
- **Out of scope:** prompts that ask the player (ETH-226), scouting (ETH-417), orders for anything but a fork, and balance (ETH-378).

### Giving an order (Nate, 2026-12-24)
- **On the map:** click a fork staircase, or press Enter on it with the inspect cursor. An adventurer standing on the tile takes the click instead, as now.
- **The strip:** a region named "Route at the fork" with one button for each staircase: "The Chandlery · Laden Way". Its tooltip is the full sign. The ordered one shows as pressed, with a check mark.
- The strip shows only while the map is on a fork floor with its signs read, its route not settled and the party not heading out. It makes room for the possessed action strip, and it isn't blocked by an adventurer on the stairs.
- The latest order counts. Choosing the ordered staircase again cancels the order, and the party goes back to its preference or stance.

### What it does
- It comes first in the order of who decides: the player's order, then the route preference, then the lead's stance.
- A member who goes down a staircase, possessed or not, still settles the route for everyone.
- It only picks the route. The party still explores, fights, heals and gathers as before, and goes down when it would have. No other AI rule changes.
- It can be given before the ordered staircase is found, once the signs are read. The party goes there when it knows the way.
- It lasts until the route is settled. It isn't part of the Prepare choices, so auto-restart and Rematch start without one.

### The command
- `orderRoute`, with the fork floor and `usual`, `alternate` or `null` to cancel.
- Refused with a reason, changing nothing: a floor that isn't a fork, unread signs, a settled route ("Those stairs have collapsed"), while heading out ("The party is heading out"), or a malformed order.
- The order is stored with the dungeon's routes and cleared when the route is settled. `STATE_VERSION` goes up by one, with a migration.

### What it says
- **Trace**, on the walk to the stairs: "Your order: the stairs to The Chandlery".
- **Log:** "You send the party to the stairs to The Chandlery." On cancel: "You leave the route to the party." When the route is settled, the existing line gives the order as the reason.
- **Map:** a mark on the ordered staircase that isn't color alone, and "Your order: the party will take these stairs" in its tooltip.
- The Codex text on forks and the keyboard help mention it.

### Edge cases to test
- An order against each preference and stance, changed twice, cancelled, and given while the party already waits on the other stairs.
- A possessed member takes the other staircase.
- The lead dies or flees, the party is split over two floors, and the stance changes after the order.
- An order given, then the party turns back for the surface.
- Save and load with an order pending. The same seed and commands give the same run (the `determinism.test.ts` script gets an order).
- Two forks in one run: the order at one says nothing about the other.
- Clicks while targeting, while possessing, on a double-click, and on a staircase whose sign is unread.
- Keyboard only, a narrow window, and `prefers-reduced-motion`.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons with no order given, holding the state version number in a scratch copy, and a 20-seed smoke run with forks on.
- Browser check of the map click, the strip, the mark and the log, with no console errors.
- Peer review: **High**, raised from Medium. It adds a command and saved state, and changes what the AI plans on.

## Notes
Separate from ETH-226 (M6), which covers prompts that ask the player. This one never asks.

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
- 2026-12-24: Claimed by Claude for M5.7 wave 4 (with ETH-416 and ETH-417), wave branch `m57-wave-4`. Nate picked a click on the map sign and a strip with one button for each staircase. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec, with orders allowed once the signs are read, before the staircase is found (criterion updated). Branch `eth-418-click-to-choose-route` off `m57-wave-4`, worktree `.claude/worktrees/eth-418`.
