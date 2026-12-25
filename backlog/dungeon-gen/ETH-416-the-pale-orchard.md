---
id: ETH-416
title: Add the Pale Orchard, an alternate stratum for the Petrified Grove
type: content
status: done
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-298, ETH-413, ETH-415]
created: 2026-12-24
updated: 2026-12-25
---

## Summary
Build the Pale Orchard: a stratum in the Underfold that forks beside the Petrified Grove, with a new family (Duskwings) and a new mini-boss (The Orchard Queen).

## Why
Each fork needs a second stratum. See `docs/design/m57-route-forks.html`, "Three new strata".

## Acceptance criteria
- [x] The stratum covers floors 13–15 to 15–17 (Danger 16–20) on the Stonewild Caverns floor type, at the rolled length of the stratum it replaces.
- [x] New family Duskwings: Ashwing cloud, Silkbinder, Husk nurse and Orchard drover. Stats and abilities agreed with Nate in the spec.
- [x] The Orchard Queen guards the last floor. Sapfeeders and Deepkin also live here.
- [x] It pays what the stratum it replaces pays: 6 Chart Fragments on arrival, and the same Lost Chart on its mini-boss.
- [x] Codex, tooltip, hint and log text for the stratum, family, monsters and mini-boss, revealed only once discovered.
- [x] Turns on both Underfold forks in live runs, and gives the Rime Larders the same Lost Chart as the Ash Kilns in the same change (validation needs the two paired first).
- [x] T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### Outline
- **Adds:** the Pale Orchard, a living stratum of moths and pale fruit that can stand in for the Petrified Grove.
- **Main parts:** four Duskwings, The Orchard Queen, one new effect (hatching), and turning on both Underfold forks.
- **The player sees:** from now on every Underfold run has two forks: Ash Kilns or Rime Larders, then Petrified Grove or Pale Orchard. Each branch has a route type.
- **Out of scope:** scouting (ETH-417), clicking a sign (ETH-418) and balance (ETH-378).

### The stratum
> **The Pale Orchard.** Trees that fruit without light. The moths keep them, and the fruit is not for the party.

It uses the Petrified Grove's floor type, encounter settings, length and Danger (16 to 20). It pays the same 6 Chart Fragments on arrival, and The Orchard Queen carries the same Lost Chart (The Last Page of the Survey).

### Duskwings
Starting numbers, set beside the Grove's and the Deepkin's monsters of the same Danger. ETH-378 tunes them.

| Monster | Role | HP | Damage | Accuracy | Evasion | Armor | Speed | MP | Danger (min/peak/max) | Weight | Threat |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Ashwing cloud | swarm | 24 | 5 | 4 | 3 | 0 | 110 | – | 15/18/22 | 5 | 8 |
| Silkbinder | caster | 40 | 6 | 4 | 2 | 1 | 95 | 8 | 16/18/23 | 3 | 10 |
| Husk nurse | support | 44 | 5 | 3 | 1 | 2 | 85 | 8 | 16/19/23 | 2 | 12 |
| Orchard drover | brute | 64 | 11 | 5 | 0 | 4 | 85 | 6 | 16/19/24 | 3 | 12 |

- **Ashwing cloud:** its hit leaves the target Dazzled (sees 3 tiles less far) for 2 turns. Dazzled adds up, so several clouds blind for longer. It can share a tile with other swarms and leaves no corpse.
- **Silkbinder:** **Silk snare** leaves the nearest member within 5 tiles Rooted for 2 turns (2 MP, 6 turns to recover). It isn't cast on someone who is Rooted or Sure-footed. No damage.
- **Husk nurse:** **Hatch** brings out one Ashwing cloud beside her (4 MP, 5 turns to recover), so 2 in all. She does it only with an adventurer in sight, and otherwise stays behind her allies.
- **Orchard drover:** **Drive on** leaves one ally within 4 tiles that is fighting Hasted for 3 turns (3 MP, 6 turns to recover). Then it fights as a brute.

### The Orchard Queen
| HP | Damage | Accuracy | Evasion | Armor | Speed | Danger | Threat |
|---|---|---|---|---|---|---|---|
| 185 | 19 | 7 | 2 | 5 | 95 | 18/19/22 | 28 |

- **Dust veil (Nate, 2026-12-24):** while any Ashwing cloud of her group lives, she is Veiled: +4 evasion, so blows and shots have 20 points less chance to land. It fades within two turns of the last cloud falling. Effects that don't roll to hit ignore it.
- **Guard:** 1 Husk nurse and 1 Orchard drover. No cloud stands with her at first, so killing the nurse early stops the veil from ever going up.
- For comparison, Old Ironbole has 200 HP, 21 damage, armor 7, speed 85 and threat 28, with four guards.

### Who else lives here
Duskwings at weight 2, Sapfeeders and Deepkin at 1. Duskwings appear in no other stratum, dungeon or pursuer group.

### Hatching (Nate, 2026-12-24)
- A new effect kind, `hatch`: puts one named monster on the nearest free tile to the user, in the user's group and already alert. With no free tile the ability can't be used and costs nothing.
- **A hatched monster pays nothing:** no XP, Trophies or loot. Its hover text and Codex entry say so. Its kill still counts for the Codex.
- It is never an elite, never rolls loot and draws no random number.
- The marker is stored on the monster, so `STATE_VERSION` goes up by one, with a migration.
- It is validated at load, covered by the guards in `docs/ARCHITECTURE.md` §11.6, and has its own event and log line: "The Husk nurse hatches an Ashwing cloud." If the party sees only the cloud, the line doesn't name the nurse.

### Turning on the forks
- The Underfold names the Rime Larders beside the Ash Kilns and the Pale Orchard beside the Petrified Grove. The Salt Catacombs lie between them, so each fork has its rejoin floor.
- The Rime Larders get the Ash Kilns' Lost Chart (The Founder's Bell Ledger), and their `STAGED_FORKS` entry goes.
- **Side effect:** the Kilns and the Grove now have a route type every run too, so ordinary Underfold runs change even for a Steady party.
- The Larderkin and Duskwings appear in the Codex as hints. The hidden-content lists in `test/content/chandlery.test.ts` and `test/ui/rimeLardersCodex.test.tsx` change to match.
- Tests that expect today's Underfold runs either switch forks off or get new expected values. The PR lists each one that changed.

### Edge cases to test
- At least 4 monsters can be drawn at every Danger from 16 to 20, and a deeper one for out-of-depth spawns.
- Hatching in a corridor, with no free tile, next to stairs, water and shelter, out of the party's sight, while Silenced, and by an elite nurse. Never more than 2 from one nurse.
- A hatched cloud pays nothing whoever kills it and however. It survives save and load, and doesn't stall the party or the floor's end.
- The veil with a cloud hatched by her nurse, with a cloud from another group (no veil), and after the last one falls.
- Silk snare on a Rooted, Sure-footed, fleeing or possessed member, and on one standing on the stairs.
- All four routes through the Underfold, down and back up. Contract items, Reaches and caches on each, and the surge.
- The Lost Chart drops from either mini-boss of a pair, never twice, and never one the guild owns.
- An older save in the middle of an Underfold run carries on without forks.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons with `--forks none`, holding the state version number in a scratch copy.
- 20-seed Underfold smoke runs: the default settings, and the alternate preferred.
- Browser check of both forks, a hatch, the veil and the Codex.
- Peer review: **High**, raised from Medium. It adds a shared effect, changes the saved state and changes the expected values of existing tests.

## Notes
Names and themes are approved. Watch the bestiary count bounds in `bestiary.test.ts`, and keep the new family out of the other strata (their `allowTags` are closed lists).

## Log
- 2026-12-24: Created from the design Nate approved in ETH-377. Wave 4.
- 2026-12-24: From ETH-297: see the Lost Chart note in the ETH-415 Log. If agreed, this item adds the Rime Larders’ Lost Chart when it turns on the forks.
- 2026-12-24: Nate agreed: this item adds the Rime Larders’ Lost Chart. Criterion updated.
- 2026-12-24: Claimed by Claude for M5.7 wave 4 (with ETH-417 and ETH-418), wave branch `m57-wave-4`. Nate picked 2 hatches for each Husk nurse with no rewards, and the Dust veil for The Orchard Queen. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec. Branch `eth-416-the-pale-orchard` off `m57-wave-4`, worktree `.claude/worktrees/eth-416`.
- 2026-12-25: Built in 5100e65e, be130137 and 59ae7696, PR #411 into `m57-wave-4`. A Husk nurse hatches only onto the eight tiles beside her; with none free the ability waits and costs nothing.
- 2026-12-25: Browser check at 59ae7696: a live Underfold run without monsters took both alternates to floor 23 and came back out with the relic. In a staged fight the nurse hatched two clouds and no more, and The Orchard Queen lost her veil a turn after the last one fell. Log, hover and Codex text are right, with no console errors.
- 2026-12-25: Fresh Claude review at 59ae7696, no blockers. Fixed in 18738030: a hatch out of sight opened the Hatch entry in the Codex, the support role's text mentioned hatching where it never applies, and three tests checked less than they said. The same Codex leak for other monster abilities is older and filed as ETH-422, and wrong text about monster MP as ETH-423.
- 2026-12-25: Results: typecheck and lint pass and 5,592 tests pass at 18738030. T0 over 20 seeds with forks off is the same in both dungeons at 59ae7696 (the later commit changes only an event field and Codex discovery). 20-seed smoke runs had no crashes and no turn-cap stalls.
- 2026-12-25: For ETH-378: the smoke runs barely reached the Pale Orchard and never met The Orchard Queen, so her fight has only been seen in staged set-ups. With a progressed party of 4, runs that prefer the alternates reached floor 8.8 on average, against 9.7 with forks off.
- 2026-12-25: Merged with ETH-418 in 52a038c3 as state version 66 (ETH-418 has 65). Real saves from versions 64 and 65 load, the second with its pending route order. 5,642 tests pass on the two items together.
- 2026-12-25: Nate gave the merge go-ahead without an outside review, after a Codex or Gemini one was recommended. Merged into `m57-wave-4` in #411.
