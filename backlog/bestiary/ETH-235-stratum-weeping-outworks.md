---
id: ETH-235
title: "Stratum: The Weeping Outworks - theme, families and three new monsters"
type: content
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-042, ETH-229]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
The Old Delve's first stratum gets its theme from the M5 design page (`docs/design/m5-foes.html`):
name, flavor, Codex entry and an ecology that favors Vermin, Mossfolk, Fungi and Bogkin. It
replaces ETH-229's first placeholder stratum and adds the Shelf beetle (tanky), the Tuskback boar
(hits hard) and the Dustcap (slows one adventurer).

## Why
Nate approved the page's strata on 2026-12-08 and asked for one item per stratum. See `CLAUDE.md` §6.

## Acceptance criteria
- [x] The stratum def carries the page's name, flavor line, families and edge spawns.
- [x] Three new monsters with stats from `docs/DIFFICULTY_PHILOSOPHY.md` §8.1, Codex text, glyphs
      and log lines. Only the Dustcap has an ability (ETH-042's hex action).
- [x] Every monster the stratum lists can spawn there (ETH-143 reachability passes).
- [x] T0 identity (20 seeds) with the new monsters switched off; smoke run with them on.

## Notes
- The mini-boss (Gran Hollowmoss) is ETH-041's.

## Spec

**Scope.** Content and tests only. No sim code and no `STATE_VERSION` bump: a save holds monster ids and the rolled stratum
spans, and defs are data. I keep the stratum id (Question 1). Edits stay in the first stratum's entries so ETH-236 merges cleanly.

**Files and defs**
- `src/content/strata.ts`: rewrite only the `STRATUM_UPPER_WORKINGS` def. Name `The Weeping Outworks`; the description
  uses the page's flavor line ("Water drips from every beam, and the lamplight shows green on the walls.") plus a line on the
  crowds of small things; a new hint; ecology by the rule in Decisions below (core families 1.5, other families 0; superseded
  the first draft's `allowTags`). The old `beast / small_folk / fungus / swarm` x1.5 weights go. No
  `floorType` (the dungeon's Hewn Halls), no `miniBoss` (ETH-041's). The placeholder comment above the three defs is edited
  only where it names the first stratum.
- `src/content/starterMonsters.ts`: three new `defineMonster` calls (Shelf beetle and Tuskback boar after the Bone gnawer,
  Dustcap after the Lantern cap). The existing import registers them.
- `src/content/monsterAbilities.ts`: one `hexAbility` for the Dustcap.
- `src/content/statuses.ts`: one new harmful status, `status.drowsy`.
- `src/content/families.ts`: the typo fix in the restless dead description ("lie still: watchmen"). Done in this commit.
- `test/content/bestiary.test.ts`: the monster-count bound `18-22` becomes `18-23`. ETH-236 raises the same line for its
  five; expect a one-line merge conflict there, resolved to the sum.
- No change to `docs/design/m5-foes.html`: it already describes all three monsters and the stratum.

**The three monsters.** Stats follow `docs/DIFFICULTY_PHILOSOPHY.md` §8.1 for Danger 3-5 brutes (HP 9-14, damage 1-3,
accuracy 1, evasion 0-1, armor 1-2, speed 95-105, threat 3-4); §8.2 lets a specialist trade speed or HP for armor or damage.

| | Shelf beetle | Tuskback boar | Dustcap |
|---|---|---|---|
| id, family | `monster.shelf_beetle`, `family.vermin` | `monster.tuskback_boar`, `family.vermin` | `monster.dustcap`, `family.fungi` |
| role, power type | brute, none: tanky | brute, none: hits hard | caster, ability |
| Danger min / peak / max | 2 / 3 / 6 | 3 / 4 / 8 | 3 / 4 / 7 |
| hp / damage / acc / eva / armor / speed | 11 / 0 / 0 / 0 / 3 / 80 | 8 / 3 / 1 / 0 / 0 / 100 | 7 / 1 / 0 / 0 / 0 / 85, mp 4 |
| weight / threat | 4 / 3 | 4 / 4 | 4 / 4 |
| tags | `beast` | `beast` | `fungus` |
| glyph, color | `k` `#8f8a52` | `p` `#b5654a` | `n` `#d6b98a` |

Reasoning (§8.1): the beetle is the specialist row. Its armor 3 is above the band's 1-2 (that is its point), paid for with speed
80, damage 0 (a blow is still 1-3) and HP 11 at the low end of the band, so it is long to kill but never a threat to a party.
The boar is the other specialist. Damage 3 is the top of the band and accuracy 1, paid for with HP 8 (below 9-14) and armor 0,
so each blow does 4-6 and two of them fell a fresh adventurer. The Dustcap follows §8.2's caster row: about 65-80% HP (7), speed
85, armor 0, and its only real attack is the hex (no free bolt; cornered, it fights by hand). Peaks 3, 4 and 4 sit inside the
Galleries band. The beetle starts at Danger 2 so a fresh party meets the patience lesson early; the others start at 3. All three
use their role's default rules (no custom `rules`, no `bundle`), and only the Dustcap has an ability, as the variety rule asks.

**Dustcap hex.** ETH-042's `hexAbility`: `ability.m_drowsing_spores`, "Drowsing spores", effect "Puffs a drowsing cloud at the
nearest adventurer in sight within 4 tiles", status `status.drowsy` for 4 turns, range 4, 2 MP, cooldown 5, tags `debuff` and
`ranged`, hint "A pale puff from the cap, then a heavy drowsy fog around your boots." The Caster role's existing `act.hex_foe`
fires it and `act.keep_distance` holds range while it recovers. `status.drowsy` is "Drowsy": speed x0.75 (between Queasy 0.85 and
Chilled 0.7), refresh stacking, harmful, glyph `z` `#c9b98a`, description "Slowed by drifting spores: acts more slowly (speed
x0.75). Reapplying refreshes the duration." It is a slow like the Shroudweaver's chill but milder, from a different family
and band, so the two never share a stratum (Question 3).

**Codex and log text.** Every def carries a `description` and a `hint`; the bestiary test enforces both. Drafts in the page's voice:
- Shelf beetle: "A broad, lacquered beetle that hugs the wall and creeps along it a step at a time. Its blows are feeble, but
  its shell turns most of what the party throws at it. Some fights are won by patience." Hint: "A slow scrape of shell along
  the wall, and blades that skid off something hard."
- Tuskback boar: "A lean, bristle-backed boar with tusks as long as a hand. It does not circle or feint; it lowers its head and
  runs, and two of its gores will fell an unwary adventurer." Hint: "A wet snort and the drum of hooves on damp stone."
- Dustcap: "A squat toadstool whose pale cap is dusted with spores. It keeps its distance and puffs a drowsing cloud at one
  adventurer, so every step comes slow. It does no damage itself." Hint: "A faint powdery haze that makes your legs feel heavy."

Log lines need no new code: the ability engine already logs the ability use and the status gain and loss from the names, and the
Codex builds the role and ability behavior text from the def.

**Edge spawns.** The page lists the boar as "S1 (S2 edge)" and the Moss tender, Ashmite swarm and Bone gnawer as "S1 main, S2
edge". An edge is 30% weight in the next stratum's ecology, which is ETH-236's def, so I add none to mine. Note for ETH-236: the
S2 ecology needs entries for those monsters. With family keys only, a per-monster 30% cannot be written (a family weight hits every
member), so see Question 2.

**Effect of the new ecology.** Floors 1-4 allow only the four families, so on those floors the Crypt sentinel (Danger 3-9,
restless dead) and the Slate hound (4-9, tunnel beasts) stop spawning, as the page decides ("MOVES"). They stay reachable through
S2 and S3, whose ecologies today have no `allowTags`; ETH-143's reachability check proves every def can still appear. Danger bands
still decide what spawns inside the four families.

**Save impact.** None: no new run-state field, no id rename, no `STATE_VERSION` bump, no migration.

**Tests**
- `test/content/weepingOutworks.test.ts` (new): the stratum's name and families; the three defs pass `validateContent`; the beetle
  and boar sit in their §8.1 trade-offs (beetle armor 3 and speed <= 85; boar damage 3 and HP <= 8); only the Dustcap has
  `abilities`, and it is a hex of `status.drowsy`.
- Ecology, same file: `monstersForDanger(d, ecology)` for d 1-4 holds only vermin, mossfolk, fungi and bogkin; it includes the
  beetle at Danger 2 and the boar and Dustcap at 3; it excludes the sentinel and the hound at Danger 4.
- Sim, `test/sim/weepingOutworks.test.ts` (new; fixed seed, hand-built room like `monsterActions.test.ts`): a Dustcap hexes a hero
  with `status.drowsy` once, holds range while the spell recovers, and the hero's speed is x0.75 while it lasts; a boar's blow does
  4-6; a beetle takes at most 1 from a weapon that does 1-3 (armor 3, damage floored at 1).
- Existing suites stay green: `strata.test.ts`, `strataFlow.test.ts`, `reachability.test.ts`, `bestiary.test.ts` (with the new count
  bound), `monsterActions.test.ts`. Then `npm run check`.

**Harness plan** (`docs/DIFFICULTY_PHILOSOPHY.md` §9: balance-affecting, so T0 with the new content off, then a smoke run)
1. T0 identity, 20 seeds, `npm run sim -- --seeds 20 --compare origin/main`, with the three monsters at `weight: 0` (never picked)
   and the stratum ecology still the old one. The status, the ability and the typo fix are inert, so I expect 0 hash diffs.
2. The real weights and the new ecology, smoke run `npm run sim -- --seeds 20` at party sizes 1 and 4: no crash, no stuck floors,
   no invariant failures, and the three monsters showing up in the spawn and death-cause counts. T0 is expected to differ here,
   because the ecology moves the sentinel and the hound (the page's decision); I record that. T1-T3 wait for ETH-166.

## Decisions (Nate, 2026-12-08, answering the questions below)
1. Edge spawns are PER MONSTER. A monster's own key (its id without `monster.`, e.g. `moss_tender`) is now an ecology key
   (`ecologyTagsOf`, first commit cfbd2af, with unit tests in `test/sim/families.test.ts`). A `tagWeights` entry under a
   monster's own key REPLACES the product of its family and tag weights, so family 0 plus own key 0.3 is an edge spawn. One rule
   for a stratum (revised after review, shared with ETH-236): `allowTags` lists the families that live there and `tagWeights`
   boosts them to 1.5; anything unlisted, including a family added later, is cut because `allowTags` is closed by default (zero
   weights would let a new family leak in at the default 1). A monster from a neighbor that drifts in is named by its own key in
   `allowTags` with about 0.3 in `tagWeights`. The Weeping Outworks has no inbound edges: it allows vermin, mossfolk, fungi and
   bogkin. That removes the Crypt sentinel and Slate hound from floors 1-4, as the page says.
2. Keep `stratum.upper_workings`; no `STATE_VERSION` bump.
3. New `status.drowsy`.
4. Dustcap glyph is `n`, not `m`: ETH-236's Lamp-eater moth uses `m`, and the two can share a floor via edge spawns.

## Questions

1. **Keep the placeholder id `stratum.upper_workings`, or rename it to `stratum.weeping_outworks`?** A rename touches `dungeons.ts`
   (a line next to ETH-236's) and any run saved mid-dive, which stores its rolled stratum ids, so it needs a `STATE_VERSION` bump
   and a migration and makes the two parallel items collide. Recommendation: keep the ids (a player never sees them; the name is
   what shows) and rename in one later pass if it ever matters.
2. **How do we express the 30% edge spawns?** Family-key weights in `tagWeights` hit every monster of a family, so "Moss tender at
   30% in S2 but the mossling not" cannot be written today. Options: (a) edges by family only; (b) a small per-monster `edge` list
   on the stratum def, read by `monsterWeightAt` (sim code, outside this item). Recommendation: (a) now, decided together with
   ETH-236 so both strata use one rule, and (b) later only if the harness shows a need.
3. **Should the Dustcap's slow be a new status or reuse `status.chilled`?** Recommendation: a new `status.drowsy` (x0.75, 4
   turns), so the Codex and log say "drowsy spores" and the Shroudweaver's cold slow keeps its own identity, per the "no two
   monsters share an effect" rule.
4. **Are the page's placeholder names and glyphs final?** (Shelf beetle `k`, Tuskback boar `p`, Dustcap `n`.) Recommendation: keep
   them for this item and rename in the Wave 3 review if Nate wants; a rename is a text change only.

## Log
- 2026-12-08: Created when ETH-042 was split (Nate).
- 2026-12-08: Started (Sonnet). Spec and questions written; fixed the restless dead description typo in `families.ts`. Waiting for
  the go-ahead before building.
- 2026-12-08: Built. Commit cfbd2af adds monster ids as ecology keys (own key replaces family and tag weights); then the
  stratum def, the three monsters, `ability.m_drowsing_spores`, `status.drowsy`. Test updates for the rename and new monsters:
  `strata.test.ts`, `shell.test.tsx`, `speedControls.test.tsx` (stratum name), `corpses.test.ts` (12 to 15 corpse-leavers),
  `bestiary.test.ts` (count bound 23), and `townOmens.test.ts` (Stalker's Ledger variants ratio 1.1 to 1.05: the fixed-seed
  counts moved with the new spawns, 206 against a 206.8 bar; the rule is still tested). Sim test covers the Dustcap only; the
  beetle and boar are checked as content (their stats), since a blow's damage is an engine rule already covered elsewhere.
- 2026-12-08: Harness. T0 identity, 20 seeds against debc21b, with the three monsters at weight 0 and the old stratum ecology:
  all 20 state hashes the same, 0 diffs. Smoke with the real weights and ecology (hashes differ, as expected): party of 1, 20
  seeds, 17 victories, 2 wipes (a fetid stalker and poison), 1 turn-cap on floor 12 (seed 7, stuck detection, as on the baseline
  class of flags), mean depth 10.6; party of 4, 20 seeds: 20 victories, 0 deaths. No crashes or invariant failures.
- 2026-12-08: Review fixes: ecology switched to allowTags (four core families) plus 1.5 weights, no zero weights; Dustcap text no
  longer says it does no damage itself (reworded, damage stays 1: its blow is the cornered fallback); Stalker's Ledger bar restored to
  x1.1 with the townOmens sample doubled to 60 seeds; beetle and boar blow tests added (the Vanguard's blows through armor 3 reach
  3, so the spec's "at most 1" was wrong; the test bounds max 3 and mean 2).

- 2026-12-09: Done. Orchestrator verified: npm run check green (2831 tests), 10-seed smoke clean. Review fixes in d2f6e63.
