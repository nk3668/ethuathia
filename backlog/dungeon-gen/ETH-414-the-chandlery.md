---
id: ETH-414
title: Add the Chandlery, an alternate stratum for the Lampless Galleries
type: content
status: done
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
- [x] The stratum covers floors 4–5 to 6–8 (Danger 4–8) on the Hewn Halls floor type, at the rolled length of the stratum it replaces.
- [x] New family Wickfolk: Taper, Tallowman, Snuffer and Dipper. Stats and abilities agreed with Nate in the spec.
- [x] The Last Chandler guards the last floor. Vermin and Tunnel beasts also live here.
- [x] It pays what the stratum it replaces pays: no arrival Fragments and no Lost Chart.
- [x] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [x] Not reachable in live runs until ETH-298 turns on the Old Delve fork.
- [x] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### What the player sees
Nothing changes in live runs until ETH-298. In a run with this fork on, the alternate branch below the first mini-boss is the Chandlery:

> **The Chandlery.** Where the mine’s candles were made. Every light the Galleries lost is burning down here, and the wax has started to walk.

It uses Hewn Halls floors, takes the length and Danger of the Lampless Galleries, and pays the same: no arrival Fragments and no Lost Chart.

### Wickfolk
Starting numbers, set beside the Galleries' monsters of the same Danger. ETH-378 tunes them.

| Monster | Role | HP | Damage | Accuracy | Evasion | Armor | Speed | MP | Danger (min/peak/max) | Weight | Threat | Glyph |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Taper | swarm | 6 | 1 | 1 | 2 | 0 | 115 | – | 4/5/10 | 6 | 3 | `γ` |
| Tallowman | brute | 18 | 3 | 1 | 0 | 1 | 75 | – | 4/6/12 | 4 | 7 | `θ` |
| Snuffer | caster | 11 | 1 | 2 | 1 | 0 | 95 | 6 | 5/7/12 | 4 | 6 | `λ` |
| Dipper | support | 12 | 1 | 1 | 1 | 0 | 95 | 9 | 5/6/12 | 3 | 6 | `δ` |

- **Taper:** quick and weak, in groups that share a tile. No trick.
- **Tallowman:** where it falls it leaves **Burning tallow**: radius 1, 4 turns, Burning for 2 turns (2 HP a turn) on party members inside (Nate, 2026-12-24). It never burns other monsters. Members already step out of fire by themselves.
- **Snuffer:** **Pinch the wick** puts the existing Snuffed status (sees 5 tiles less far) on the nearest member within 5 tiles for 5 turns. 2 MP, 6 turns to recover.
- **Dipper:** **Wax coat**, a 4 HP shield for 8 turns on an ally in the fight within 4 tiles. 3 MP and 5 turns to recover, so it has three coats in it before it runs dry.

Three of them reach Danger 12 because the Old Delve's return surge draws from the local stratum at up to Danger 12.

### The Last Chandler
| HP | Damage | Accuracy | Evasion | Armor | Speed | Danger | Threat | Glyph |
|---|---|---|---|---|---|---|---|---|
| 44 | 5 | 3 | 0 | 5 | 75 | 5/7/11 | 14 | `ψ` |

- **Burns down (Nate, 2026-12-24):** below half HP the wax runs off and the Chandler is **Guttering**: 4 less armor, half again as fast and +2 damage. Healed back above half, it fades within two turns. Log, the first time: "The wax runs off The Last Chandler, and the flame climbs."
- **Guard:** 3 to 4 Tapers and 1 Snuffer.
- For comparison, Foreman Dunmarrow has 36 HP, 6 damage, armor 2, speed 100 and threat 14.

### Who else lives here
- Wickfolk at weight 2. Vermin and Tunnel beasts at 1.
- Gloam rats and Pit badgers are left out: they are too weak to matter at Danger 4.
- The Lamp-eater moth comes at 0.3. A moth belongs near candles, but it snuffs lights just as the Snuffer does.

### Engine additions
- **On death:** a monster def may name a ground zone it leaves where it falls. It happens on any death and draws nothing random. The zone's owner is gone by then, so a member it kills is reported as killed by the burning tallow, and nobody hunts for the owner.
- **HP check on a trigger:** `Trigger.belowHpPct` runs a trigger only while its holder is below that share of its HP.
- Both are validated at load, explained in the Codex, and unused by existing content.
- The Snuffed status's hint names only the moth, so it becomes neutral text.

### Hidden until it can be met
The Codex lists unmet monsters, families, abilities and statuses as hints. One shared check leaves out whatever is found only in a stratum that no dungeon names yet, unless it is already discovered. ETH-415 and ETH-416 reuse it. Naming the stratum in ETH-298 turns its entries on.

### Out of scope
Turning the fork on (ETH-298), route types and signs (ETH-413), and balance (ETH-378).

### Edge cases to test
- At least 4 monsters can be drawn at every Danger from 4 to 8, and Wickfolk never appear in another stratum, dungeon or surge.
- A Tallowman killed by a blow, a bolt, a status and another zone, in a doorway, beside a wall and on stairs. Two puddles that overlap. A member killed by the puddle.
- The Last Chandler crossing half HP both ways, and dying in one blow from above half.
- The Dipper never coats itself, and runs dry.
- Placement rules pass with the Chandlery as the Galleries' alternate in a test dungeon.
- Codex rows for all of it are absent today and present once a dungeon names the stratum.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons with forks off. `STATE_VERSION` stays at 63.
- A 20-seed smoke run with `--forks stratum.middle_workings:stratum.chandlery --fork-route alternate`.
- Browser check of the monsters, the puddle and the Codex.
- Peer review: **Medium**.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 2.
- 2026-12-24: Claimed by Claude for M5.7 wave 2 (with ETH-413), branch `eth-414-the-chandlery` off `m57-wave-2`, worktree `.claude/worktrees/eth-414`. Nate picked the Chandler that burns down and a radius 1 puddle that lasts 4 turns.
- 2026-12-24: Nate approved the spec.
- 2026-12-24: Built by a Claude subagent (Sonnet), checked by Claude (Opus). T0 over 20 seeds with forks off: all the same in both dungeons. Smoke, 20 seeds on each route: 10 victories on the usual route and 7 in the Chandlery, no throws. Browser: the puddle, monsters, Guttering line and Codex pages are right, with no console errors.
- 2026-12-24: Nate decided the Wickfolk leave no corpses: wax is not flesh.
- 2026-12-24: The browser check found the Guttering line naming The Last Chandler "#249". Fixed here by giving `statusApplied` the monster's kind and names. The same fault in older status lines is ETH-419.
- 2026-12-24: For ETH-298: delete the `STAGED_FORKS` entry in `tools/content-reachability.ts` when the Old Delve names the Chandlery. The tool reports it as stale if it is left.
- 2026-12-24: For ETH-378: stuck detection fired in 8 of 20 Chandlery runs, against 5 of 20 on the usual route.
- 2026-12-24: PR #404. A fresh Claude reviewer (`eth-reviewer`) found no blockers, two minor findings and three nits, all fixed in b1aa2a46. The Guttering line is said once for each time the Chandler drops below half HP, not once a fight as the spec has it: a second time needs it healed above half first, and the line is true again.
- 2026-12-24: Nate gave the merge go-ahead. Merged into `m57-wave-2` in #404, with the full tests run on both items together.
