---
id: ETH-415
title: Add the Rime Larders, an alternate stratum for the Ash Kilns
type: content
status: done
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
- [x] The stratum covers floors 7–8 to 9–11 (Danger 10–14) on the Cellblock Fortress floor type, at the rolled length of the stratum it replaces.
- [x] New family Larderkin: Hookhand, Curing hound, Brinewife and Hanging side. Stats and abilities agreed with Nate in the spec.
- [x] The Provisioner guards the last floor. Saltbound and Giants also live here.
- [x] It pays what the stratum it replaces pays: no arrival Fragments. ETH-416 adds its Lost Chart, the same one as the Ash Kilns, when it turns on the fork.
- [x] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [x] Not reachable in live runs until ETH-416 turns on the Underfold forks.
- [x] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### Outline
- **Adds:** the Rime Larders, a cold stratum that can stand in for the Ash Kilns.
- **Main parts:** four Larderkin, The Provisioner, and three small engine additions (a pull, a monster that holds still, a heal on blows against a Chilled target).
- **The player sees:** nothing in live runs until ETH-416 turns on the Underfold forks.
- **Out of scope:** turning the fork on and the Lost Chart (ETH-416), choosing a route (ETH-298), and balance (ETH-378).

### The stratum
> **The Rime Larders.** Cold stores for a garrison nobody remembers. The meat is still hanging, and some of it is still owed to someone.

It uses Cellblock Fortress floors, the Ash Kilns' encounter settings, length and Danger (10 to 14), and pays no arrival Fragments.

### Larderkin
Starting numbers, set beside the Kilns' and Catacombs' monsters of the same Danger. ETH-378 tunes them.

| Monster | Role | HP | Damage | Accuracy | Evasion | Armor | Speed | MP | Danger (min/peak/max) | Weight | Threat | Glyph |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hookhand | brute | 26 | 5 | 3 | 1 | 1 | 95 | 6 | 9/11/15 | 4 | 10 | `ξ` |
| Curing hound | skirmisher | 16 | 4 | 3 | 2 | 0 | 120 | – | 9/10/15 | 5 | 7 | `η` |
| Brinewife | caster | 24 | 3 | 3 | 1 | 1 | 90 | 10 | 10/12/15 | 3 | 10 | `φ` |
| Hanging side | brute | 40 | 8 | 3 | 0 | 2 | 75 | – | 10/12/15 | 3 | 10 | `π` |

- **Hookhand:** **Meat-hook** drags the farthest member in sight within 5 tiles (Nate, 2026-12-24) up to 3 tiles toward it and leaves them Hobbled for 2 turns. No damage. 2 MP, 6 turns to recover. It is never used on someone already beside it.
- **Curing hound:** a pack hunter. Its bite leaves the target Chilled (speed ×0.7) for 2 turns.
- **Brinewife:** **Brine-mend** heals the most hurt ally within 4 tiles for 8 HP (3 MP, 4 turns to recover). **Cold brine** leaves the nearest member within 5 tiles Chilled for 4 turns (2 MP, 5 turns to recover). She mends first, and runs dry.
- **Hanging side:** hangs still while it is unhurt and no member is within 2 tiles, then fights like any brute. It is visible and counts as an enemy, so a ranged attack can bring it down off its hook early.

All of them are cured meat or long dead and leave no corpse, except the Curing hound.

### The Provisioner
| HP | Damage | Accuracy | Evasion | Armor | Speed | Danger | Threat | Glyph |
|---|---|---|---|---|---|---|---|---|
| 88 | 8 | 3 | 0 | 4 | 90 | 12/13/14 | 26 | `ε` |

- **Collects what is owed (Nate, 2026-12-24):** each blow he lands on a Chilled adventurer heals him 6 HP. Killing the Brinewife or cleansing the chill stops it. Log: "The Provisioner takes what is owed from Mira."
- **Guard:** 2 to 3 Hookhands and 1 Brinewife.
- For comparison, Kilnmaster Orsolt has 92 HP, 8 damage, armor 4, speed 85 and threat 26.

### Who else lives here
Larderkin at weight 2, Saltbound and Giants at 1. Larderkin appear in no other stratum, dungeon or pursuer group.

### Engine additions
- **Pull:** an effect that moves the target toward the user, the mirror of the existing push. It stops at walls, closed doors and other actors, and a Rooted target doesn't move. It gets its own event and log line.
- **Farthest:** a target preference for abilities, beside "nearest".
- **Holds still:** a monster rule that waits while the monster is unhurt and no member is within a set distance. It stores nothing.
- **Target status on a trigger:** a trigger may run only when the other party has a given status.
- All are validated at load, explained in the Codex, covered by the guards in `docs/ARCHITECTURE.md` §11.6, and unused by existing content.

### Staying out of live runs
- No dungeon names the stratum. The Codex leaves its entries out through the check from ETH-414.
- `STAGED_FORKS` gets an entry for it beside the Ash Kilns, which ETH-416 removes. ETH-298 removes the Chandlery's entry in the same place, so expect a small merge conflict.
- `STATE_VERSION` isn't changed here.

### Edge cases to test
- At least 4 monsters can be drawn at every Danger from 10 to 14, and a deeper one for out-of-depth spawns.
- The pull through a doorway, around a corner, past an ally, onto stairs, a hazard and a vent, and on a Rooted target. Two Hookhands on one member.
- The Hanging side when a member walks past at 2 and 3 tiles, when shot, when healed back to full, when its group is alerted, and when it starts asleep. The party never waits on one that holds still.
- The Provisioner's heal against a Chilled target, one that isn't, a warded one, on a miss, and at full HP.
- Placement rules pass with the Larders as the Kilns' alternate in a test dungeon.
- Codex rows for all of it are absent today and present once a dungeon names the stratum.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons.
- A 20-seed Underfold smoke run with the Larders as the Kilns' alternate, on that route.
- Browser check of the monsters, the drag, a Hanging side and the Codex.
- Peer review: **Medium**.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 3.
- 2026-12-24: From ETH-297: content validation lets two strata carry one Lost Chart only once a dungeon pairs them as alternates, which ETH-416 does. Proposal, to settle in the spec: leave the chart out here and let ETH-416 add it.
- 2026-12-24: Nate agreed: ETH-416 adds the Lost Chart, not this item. Criterion updated.
- 2026-12-24: Claimed by Claude for M5.7 wave 3 (with ETH-298), wave branch `m57-wave-3`. Nate picked the Provisioner who heals from blows on Chilled adventurers, and a Hookhand that drags the farthest member. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec. Branch eth-415-the-rime-larders off m57-wave-3, worktree .claude/worktrees/eth-415.
- 2026-12-24: Built in 4fdf4903, PR #407 into m57-wave-3. Settled during the build: a Hanging side comes down for a member it can see within 2 tiles, or once hurt. Departures: a `fartherThan` use-when clause the spec doesn't name; Meat-hook doesn't skip an already Hobbled target; a Rooted target isn't moved but is Hobbled.
- 2026-12-24: Fresh Claude review, no blockers. Fixed in 5ba135b6: a Hanging side posted as the Cold Crucible's Guardian could leave its post for good and stall the party. Also fixed the log line for a drag that moves nobody, and smaller test and text findings.
- 2026-12-24: Nate decided that the Hookhand doesn't skip adventurers it can't move, so in single file its hooks can be wasted.
- 2026-12-24: Results at 5ba135b6: typecheck and lint pass, 5,499 tests pass, and T0 over 20 seeds is the same in both dungeons. Smoke run at 4fdf4903, 20 Underfold seeds, four adventurers: no crashes, no victories on either route, stuck detection in 10 runs with the Larders and 11 with the Kilns. The corridor loop found here is ETH-421.
- 2026-12-24: Nate gave the merge go-ahead. Merged into `m57-wave-3` in #407, with the full tests run on both items together (5,537 passed).
