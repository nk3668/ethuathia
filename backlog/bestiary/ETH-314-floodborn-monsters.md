---
id: ETH-314
title: The Floodborn - three native water monsters for flooded floors
type: content
status: done
priority: P2
milestone: M5.5
epic: bestiary
size: M
depends_on: [ETH-230, ETH-249]
created: 2026-12-14
updated: 2026-12-21
---

## Summary
A small family of swimmers that live in deep water, so flooded floors have their own creatures and the swimmer tag (ETH-249) has real monsters to test against before the Cisterns arrive. They spread across the Danger range of both flooded strata: the Drowned Cisterns (Danger 4 to 7) and the Black Fathoms (16 to 21).

## Why
Nate (2026-12-14), during the ETH-249 split: the flooded floor type should come with around three monsters that fit its theme.

## Acceptance criteria
- [x] A new family, **the Floodborn** (working name), with three monsters. Proposed (names, stats and glyphs settle in the spec; clean-room):

  | Monster | Danger | Role | Hook |
  |---|---|---|---|
  | **Silt lamprey** | about 4 to 7 | fast skirmisher, swimmer | Latches on: its bite applies `status.bleeding`. Comes in pairs. |
  | **Reedwhip** | about 5 to 8 | controller, swimmer | Lashes from the water: its hit applies `status.hobbled`, so a party wading after it gets slower still. |
  | **Deepmaw** | about 16 to 20 | brute, swimmer | A huge jaw under the surface of the vast flooded halls; slow on land, hits very hard. |

- [x] Existing statuses and the ability engine only: no new mechanics beyond the swimmer tag. Hint, description, Codex text and log lines for each.
- [x] They spawn only on flooded floors: ETH-137 and ETH-252 add the family to their ecology. The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs).
- [x] Glyphs: three more distinct glyphs. The page already needs 23 for the Underfold, so check them against ETH-254’s glyph reservations and both font weights.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; a fixed-seed sim test on a hand-built map with deep water (a swimmer crosses water at full speed and the party doesn't).

## Spec
Status: drafted 2026-12-15 (ETH-314 Phase 1), waiting for Nate. Peer-review priority: **High** (swimmer movement and placement rules in the spawn code, new RNG-visible pool entries, new monster stats; the Old Delve's T0 must stay identical).

### What the player sees
- Flooded floors (the Drowned Cisterns and the Black Fathoms) gain a family of things that live in the water. Lampreys and reedwhips start in the ponds, so the party meets them while wading or when it passes a bank. A deepmaw lies in the big ponds of the Fathoms.
- Each is a plain monster on existing mechanics: stats, one on-hit status or one existing hex ability, and the `swimmer` tag (ETH-249: deep water costs it no extra energy, goal maps charge it a plain step).
- No new terrain, status, ability kind, Effect kind or tag. The only new rule is where a swimmer may be placed.

### The family: `family.floodborn` ("Floodborn")
Clean-room check: `lamprey`, `reedwhip`, `deepmaw`, `floodborn` and `silt` appear nowhere in `src/`, `docs/` or `backlog/` except this item, ETH-137, ETH-252, ETH-249 and the M5.5 page (which say "the Floodborn join the ecology"). The Mistcaller's Undertow tree uses *Grasping Tide, Riverborn, Undertow Pull, Water Shield, Tidecaller, Drowning Grip, Stillwater, Riptide*: no name overlaps (the tree names are class talents, not monsters). The page's planned Fathomkin and Tidewrights are not built yet (ETH-252). The family key `floodborn` is not a monster tag.

Family text: "Things of the standing water that were never anything else: they feed on whatever wades. They ignore the water that slows everyone else." Glyph `ζ` in `#6aa7b5`. Hint: "A ripple against the current where nothing should be swimming."

| Monster | Role | Danger (min / peak / max) | Stats (hp / dmg / acc / ev / armor / speed) | Mechanic | Threat / weight |
|---|---|---|---|---|---|
| **Silt lamprey** (`monster.silt_lamprey`), glyph `ζ` `#6aa7b5`, tags `beast`, `swimmer` | skirmisher | 4 / 5 / 8 | 9 / 2 / 2 / 2 / 0 / 115 | On hit: `status.bleeding`, 3 turns (the Seam-crawler's bundle). Comes in pairs: the existing `squad.hunting_pack` (2 to 4 skirmishers, from Danger 5) and `squad.solo_scout` already produce them, no new squad. | 5 / 5 |
| **Reedwhip** (`monster.reedwhip`), glyph `Γ` `#8fbf6a`, tags `beast`, `swimmer` | caster | 5 / 6 / 9 | 13 / 1 / 2 / 1 / 0 / 90, mp 4 | Ability `ability.m_snaring_lash` (a `hexAbility`, like Grave-chill): lashes the nearest adventurer in sight within 3 tiles with `status.hobbled` for 4 turns (speed x0.6), mp 2, cooldown 5, tags `debuff`, `ranged`. Hobbled and a wade's double energy cost stack. See Q3 for the alternative (the hit applies it). | 4 / 4 (built; the first spec said 6, see the Log) |
| **Deepmaw** (`monster.deepmaw`), glyph `Θ` `#3f7fa5`, tags `beast`, `swimmer` | brute | 12 / 17 / 21 (see Q2) | 52 / 11 / 5 / 0 / 2 / 80 | None: hits very hard, slow. Its speed is 80 on dry ground as well (the page's "slow on land" is just its base speed; no land penalty mechanic is added). | 16 / 3 |

Stats check against section 8. Lamprey: Danger 3 to 5 brute is HP 9 to 14, damage 1 to 3; skirmisher is 75 to 85% HP, speed 110 to 125, +1 to 2 evasion, so 9 HP, 2 damage, speed 115, evasion 2 (the Seam-crawler is HP 12 at Danger 5 to 11, so 9 is right one step lower, and an on-hit bleed is its extra hazard). Reedwhip: Danger 6 to 8 brute is HP 16 to 24, a caster is 65 to 80% HP, speed 80 to 100, so 13 HP, speed 90, `hex` like Grave-chill. Deepmaw: the 12+ row adds 8 to 10 HP, +1 to 2 damage, +1 accuracy, +0.5 to 1 armor per +3 Danger over the 9 to 11 row (HP 25 to 36, damage 4 to 6); at Danger 17 that is about HP 52, damage 9, accuracy 6, armor 3. I take HP 52, damage 11 ("hits very hard"), accuracy 5, armor 2 and speed 80 (a specialist trades speed and evasion for HP and damage), staying between the Harpooner's damage 10 and the Anvil crab's HP 56. Threats follow the nearby bands (Seam-crawler 6, Delver pickman 6, Cured husk is planned near 10 to 14); the Deepmaw's 16 is a first guess for the capstone to move. All three sit inside `speed` 75 to 130. T1 to T3 wait for the M5.5 capstone (ETH-166).

Text (every def needs name, description, hint, tags; the Codex and tooltips read them, the log uses the standard sighting, hit, kill and status lines):
- Silt lamprey: "A flat grey eel-thing with a ring of teeth that latches on and does not let go. It hunts in pairs, quick through the water and ordinary on land, and every bite leaves a wound that keeps bleeding." Hint: "A ripple against the current, a flash of teeth, and the water clouds red."
- Reedwhip: "A thin, green, many-jointed thing like a stand of reeds that grew a spine. It lashes from the water, and each lash leaves the feet caught and dragging." Hint: "Reeds that move against the wind, and then a slap at the ankles."
- Deepmaw: "A jaw as long as a rowing boat that lies under a black surface and waits. It is slow and it does not need to be quick: one bite fells a fresh adventurer." Hint: "The whole pond bulges, then the surface opens."
- Ability `ability.m_snaring_lash`: name "Snaring lash", effect "Lashes the nearest adventurer in sight within 3 tiles, hobbling them", hint "A green whip of water-weed across the shins."
- Codex and tooltips: no UI change. Monster entries already show description, hint, stats and role; the three descriptions state that the creature swims and what a swimmer is ("water does not slow it"). `terrain.deep_water` already says swimmers ignore the slowdown. The log needs no new line: a bite, a lash and a status already have their lines (the lash is a `hex` ability, logged by the existing ability line). A new wade-by-monster line is not needed.

### Glyphs
The 52 Latin letters are spent (the page and the bestiary use every one; `l` and `I` are unusable, `z` is for sleep, `≈` for water). So the three take Greek letters from the pool ETH-254 bundled and did not reserve: `ζ`, `Γ`, `Θ` (the reserved nine are `Σ ξ Ψ Ω Φ Π Δ Λ μ`). They are not case twins of a reserved letter (`ξ`/`Ξ`, `Ψ`/`ψ`, `Λ`/`λ` would be confusable), are not near any Latin letter in use (`Θ` against `O`/`Ω` is the closest, a bar through a round letter; if it reads too close on the map, `Γ` and `ζ` stay and I swap it), and `Γ` U+0393, `ζ` U+03B6 and `Θ` U+0398 lie in the font's Greek range (`U+0384-03A1`, `U+03A3-03FF`). Verify in both weights with the existing cmap reader (`test/ui/fontCmap.ts`). Wiring: add the three to `GREEK_PROBE` (`src/ui/map/theme.ts`) so the atlas loads them, add a "used Greek" list beside `RESERVED_GREEK` in `test/ui/rankMarks.test.ts` and in `docs/VISUAL-DESIGN.md` 4.6, and keep the "regular monster glyphs are distinct" test green (no other monster uses them).

### Spawning swimmers in water
Today nothing can start in water: `newMonster` itself builds an entity without checking terrain; the real gate is in three places: `spawnMonster` (`monsters.ts` line 130, throws on non-Floor), `canPlaceOnTile` (`encounterShared.ts`, Floor only, used by room squads and `pickClusteredTile`), and the floor tile lists in `respawnFloor`, patrols (`encounterPatrols.ts`), return surge (`encounterSurge.ts`), sleepers and mini-boss guards. `gen.flood` keeps 8 dry tiles in every room, so a room is never all water.

Proposal (Q4 recommends it): widen only the swimmer path, leaving every non-swimmer draw identical.
1. A pure helper `canStandOn(def, terrainCode)`: Floor for everyone, plus DeepWater for a def whose `tags` include `swimmer`. (`isSwimmer` in `entities.ts` reads an entity; the helper reads the def so generation can use it. One place for the rule.)
2. `canPlaceOnTile` uses it. `pickClusteredTile` gets one change for swimmers only: the valid tiles are Floor or DeepWater; when the room has DeepWater tiles among them, it picks from those (one `rng.pick`, as today), else from the dry tiles. For a non-swimmer the candidate list and the single draw are exactly as now, so nothing else on any floor moves and the Old Delve and every other stratum (no swimmer in their pool) stay hash-identical.
3. `spawnMonster` accepts a DeepWater tile for a swimmer (tests, summons, hand-built maps). A wall still throws.
4. `respawnFloor` (the return trip): a swimmer's tile is drawn from the water tiles when the floor has any free; one `rng.int` either way. Return surge and patrols stay dry-only, so a swimmer there starts on a dry tile (legal, ordinary on land); this is noted, not built, unless Nate wants it (idea, not filed).
5. Invariants: monsters on DeepWater are legal for a swimmer. The invariant that exists today flags only features in water (`invariants.ts` line 156); I add a check that a non-swimmer monster is not on DeepWater at generation (a swimmer or a wading non-swimmer chasing in is not a failure), so a regression in the picker is caught. The existing placement test (`deepWater.test.ts`, "never puts a spawn on water") is updated: a swimmer may.

Movement and AI, confirmed by reading the code and by `test/sim/deepWater.test.ts`: `pathGridFor` builds the monster's grid with `swimmer: isSwimmer(actor)`, so all role rules use a plain-step cost in water; `stepCost` returns 100 for a swimmer into water, so it acts at full speed. A non-swimmer monster still chases into water (existing test "without the tag can still chase into water"), paying the wade (200) and the 3-cost path, so it prefers dry detours. Flee, fall-back and the threat flee map use the same swimmer-aware grid. So a swimmer does not need new AI. The one gap I see: `memoryPathGrid` (`ai/navigate.ts`) is for the party's own knowledge and does not matter for monsters.

### Reachability (ETH-143) and the Old Delve
The two flooded strata exist now with placeholder ecologies (`src/content/underfoldStrata.ts`): `stratum.drowned_cisterns` allows bogkin, vermin, tunnel_beasts; `stratum.black_fathoms` allows bogkin, restless_dead, tunnel_beasts, with `dangerCap: 12`. No `DungeonDef` edit is needed. This item adds `floodborn` to both strata's `allowTags` and `tagWeights` (1.5 like the others), a two-line change in each stratum entry, so the family is reachable now and ETH-137 and ETH-252 rework the rest in Waves 5. The Old Delve strata allow only vermin, mossfolk, fungi, bogkin etc., so the new family never spawns there and the other five Underfold strata are unchanged.

Gap found: the Black Fathoms' `dangerCap: 12` means monsters are drawn as if the Danger were at most 12, so a Deepmaw at Danger 16 to 20 never spawns until the cap goes. The ETH-143 tool reads the stratum's ecology without the cap (`tools/content-reachability.ts` `floorsOf`), so it would call a 16 to 21 Deepmaw reachable while the game never drew it. Q2 handles it. I would also teach `floorsOf` to apply `dangerCap` (a small tool fix with a test), so a def hidden by a cap is flagged; it is in scope (it is how we know ETH-314's defs are reachable) and costs a few lines. The existing test in `test/content/bestiary.test.ts` ("a def with max >= 14 needs peak <= 12") must allow a deep Underfold def: relax it to `peak <= 12 || min >= 12`.

### Tests
- New `test/sim/floodborn.test.ts` (fixed seeds, hand-built maps with `~`, `withoutClassAbilities()`):
  - A swimmer given a pond and a target across it reaches the target in the plain number of steps at full speed, while the party's hero takes the wade (the energy and turn counts of `deepWater.test.ts`, the real scheduler) on the same map. A non-swimmer rat on the same map is slower or takes the dry detour.
  - `spawnMonster` places a lamprey on a `~` tile, still throws for a wall and for a non-swimmer on water.
  - Generation: on `floor.flooded` and `floor.flooded_vast` seeds 1 to 20, no non-swimmer monster starts on water; a swimmer starts in water when its room has any; over many Cisterns seeds the lamprey and reedwhip appear, over Fathoms seeds the deepmaw appears.
  - The Old Delve pool at every Danger holds none of the three; `monstersForDanger(d, ecology)` for Cisterns and Fathoms holds them at the expected Danger.
  - Per monster: the lamprey's bleed lands and stacks, the reedwhip's lash applies hobbled once and respects its cooldown and MP, the deepmaw hits for its damage; role rules are the role defaults.
- Content: `validateContent` and `checkGame` stay clean (`bestiary.test.ts`: raise the 33 count bound to cover the new three; ETH-140 raises the same line, so I keep the edit to that one literal and the peak line), names unique and clean-room, the three glyphs single-cell and in `GREEK_PROBE` and both font weights, `reachability.test.ts` stays empty (plus a `dangerCap` case for the tool fix).
- Section 11.6 guards: Codex discoverability (`test/ui/codex.test.tsx`, the `monster` probe discovers each new entry from a sighting event); the `StatusResistMode` sweep and statuses are unchanged (no new status); no new `Effect` kind, `ItemPropertyKind` or range config. I add the three ids to the ranges the stat-sweep tests read where they enumerate monsters.
- Verification runs (record the commit hash in the Log): `npm run check`; T0 `npm run sim -- --seeds 20 --compare b844fc9` must show 0 state-hash diffs (Old Delve default dungeon); then a smoke run `npm run sim -- --seeds 20 --dungeon dungeon.underfold` before and after, comparing the per-monster spawn table (ETH-239) to show lampreys and reedwhips in stratum 2, deepmaws in stratum 6, no crash or stall, and no spawn of the three elsewhere. A pre/post Underfold diff is expected for strata 2 and 6 only.

### Save and version
No `STATE_VERSION` change: monsters are plain entities, `Terrain` code 2 already exists (ETH-249), no new serialized field. A save made before this build has no Floodborn and loads unchanged. If any serialized shape ends up changing during the build I will stop and ask before bumping (currently 58).

### Files
`src/content/families.ts` (family), a new `src/content/floodbornMonsters.ts` (three defs and the lash ability; the monster files are ~150 lines each), `src/content/monsterAbilities.ts` (the lash, or in the new file if it fits better) and their index exports; `src/content/underfoldStrata.ts` (two ecologies); `src/sim/combat/monsters.ts` (`spawnMonster`, `respawnFloor`), `src/sim/combat/encounterShared.ts` (`canPlaceOnTile`, `pickClusteredTile`); `src/sim/invariants.ts` or `src/sim/combat/invariants.ts` (the check); `src/ui/map/theme.ts` (`GREEK_PROBE`); tests as above; `tools/content-reachability.ts` (cap); `docs/VISUAL-DESIGN.md` 4.6, `docs/design/m55-deep.html` and `docs/design/README.md` (the Cisterns and Fathoms ecology rows and the Floodborn; the same version is re-published as an artifact by whoever republishes, I will not publish), and the ETH-137 and ETH-252 items (Notes lines saying the Floodborn are already in the ecology). Shared spots with ETH-140: `bestiary.test.ts` count bound and `INDEX.md` rows only; `underfoldStrata.ts` is edited at the Cisterns and Fathoms entries, ETH-140 at the Salt Catacombs entry.

### Optional additions (not in scope, for Nate to pick)
- Return-trip surge and patrol swimmers placed in water, so a returning party is bitten from the pond too.
- A "wades after prey" Codex line on `terrain.deep_water` naming the Floodborn once discovered.
- A fourth Floodborn that is not a swimmer biter but a surface hazard (a drifting ground zone), if ETH-137 wants more variety.

## Questions
1. **Overlap with the page's planned monsters (ETH-137, ETH-252).** The M5.5 page and those items already plan a Sluice-eel (`e`, Bogkin skirmisher swimmer, 4/5/9, HP 8 dmg 2 ev 2 spd 120) and a Trench-gulper (`Ω`, Fathomkin skirmisher, 17/19/25, "mostly mouth, surfaces beside the wader"). The Silt lamprey is the same fast skirmisher swimmer as the eel at the same Danger, and the Deepmaw is the big water biter the gulper is.
   - A) Floodborn replace them. ETH-137 drops the Sluice-eel (lamprey takes the slot), ETH-252 drops the Trench-gulper (Deepmaw takes the "huge mouth" niche, `Ω` is freed), and I edit the page and both items now.
   - B) Keep both, differentiate: the eel stays a pure-speed ripple with no status, the lamprey is the bleeding latcher; the gulper stays a fast skirmisher at 17+, the deepmaw is the slow brute.
   - C) Replace only the eel, keep the gulper.
   - Recommendation: A. Three monsters were meant to be the flooded floors' own fauna, and two near-twins per stratum weaken both. It also frees `Ω` and one Cisterns slot.
2. **Deepmaw Danger band versus the Black Fathoms' `dangerCap: 12`.** The item says about 16 to 20, but the stratum draws monsters as if Danger were at most 12 until ETH-252 removes the cap, so a 16 to 21 Deepmaw would pass the ETH-143 check yet never spawn, and an existing test caps the peak of any wide-band monster at 12.
   - A) `{min 12, peak 17, max 21}`: it appears now at low weight under the cap (taper 0.25 at the Danger 12 edge), grows to full weight at 17 when the cap goes, and I relax the peak test to `peak <= 12 || min >= 12`. Reachable and playtestable now.
   - B) Keep 16 / 18 / 21 and exempt the Deepmaw from the reachability check until ETH-252 removes the cap (it is never seen before Wave 5).
   - C) Raise the Fathoms cap from 12 to 16 here.
   - Recommendation: A (C moves every other monster in the stratum).
3. **How the Reedwhip hobbles.**
   - A) A ranged hex ability, "Snaring lash", range 3, hobbled for 4 turns, mp 2, cooldown 5; it is a caster (the existing hex role rules and Grave-chill pattern), so it hobbles a party on the bank and a party wading is lashed under fire, matching the Cisterns page.
   - B) Its melee hit applies hobbled (a bundle on-hit trigger like the lamprey's bleed), role brute or skirmisher, no ability: simplest, but it only matters to someone who walks into the water next to it.
   - Recommendation: A: it is what makes the reedwhip a controller, and `hexAbility` is existing machinery. The one risk is stacking with a wade (hobbled x0.6 and a wade's double energy cost), which the capstone tunes via cooldown and turns.
4. **Where swimmers start.**
   - A) In the water: widen swimmers' placement (the proposal above): a swimmer's tile is drawn from the room's deep-water tiles when it has any (else dry), the same rule in `respawnFloor`; surge and patrols stay dry.
   - B) At the pond's edge only: a swimmer starts on a dry tile next to deep water and enters the water when it chases. No change to `spawnMonster` or to what stands on water, but it can never ambush from the middle of a pond and they are visible on dry land at the start.
   - C) A, and also place surge and patrol swimmers in water.
   - Recommendation: A: it is what the item asks for ("start in ponds"), the change is limited to swimmers so non-swimmer draws and the Old Delve stay identical, and it is one tested helper.

## Notes
- If a name collides with something already in the game, rename it in the spec. Check the Mistcaller's Undertow tree and the Tidewrights family (ETH-252) for overlap in theme.
- ETH-313 (Nate, Q4 B) puts the flooded floors into Underfold strata 2 and 6 now, with no water monsters. **Monsters cannot spawn on water yet:** `newMonster` in `src/sim/combat/monsters.ts` (line 130) rejects any non-Floor tile and the spawn pickers use Floor only, and `gen.flood` keeps every spawn on dry floor. Swimmers that should start in ponds need `newMonster` widened for them, or an edge-of-pond placement rule.

## Log
- 2026-12-14: Created at Nate's request during the ETH-249 split.
- 2026-12-14: Leave Σ ξ Ψ Ω Φ Π Δ Λ μ to their assigned monsters, z to sleep and ≈ to deep water (ETH-254).
- 2026-12-15: Note from ETH-313: the flooded floors are live in the Underfold; swimmers cannot spawn in water until this item widens `newMonster`.
- 2026-12-15: Replanned to M5.5 Wave 3 (waves now hold two items that build in parallel; Nate).
- 2026-12-15: Started (status in-progress) in M5.5 Wave 3, lane B, with ETH-140; branch eth-314-floodborn, worktree .claude/worktrees/eth-314, cut from m55-wave-3 at b844fc9. Spec and four questions drafted; waiting for Nate. No code yet.
- 2026-12-15: Nate answered the four spec questions: Q1 B (against the recommendation: keep the Sluice-eel and Trench-gulper, differentiate; notes added to ETH-137, ETH-252 and the M5.5 page), Q2 A (Deepmaw 12 / 17 / 21, the peak test relaxed to "peak <= 12 or min >= 12", the reachability tool applies dangerCap), Q3 A (Snaring lash, a ranged hex, caster), Q4 A (swimmers start in water: the room's deep-water tiles when present, else dry; the same in respawnFloor; surge and patrols stay dry; a generation check that no non-swimmer starts on water). Glyphs ζ Γ Θ approved to try.
- 2026-12-15: Review fixes. Reedwhip threat 6 to 4 (601e6f4): casters appear only as the second slot of Shield & bolt and 6 rarely fit the room budget (7 spawns in 20 Underfold runs, then 42). Cisterns now allow the lamprey and reedwhip by monster key, not the family: the return surge's Danger window is the dungeon bottom's (21 to 25 in the Underfold) but its pool comes from the local floor's ecology, so a family-wide Cisterns entry let the Deepmaw (max 21) fill every non-patrol surge slot there. Surge room squads now draw from dry tiles only (surge swimmers start dry, Q4 A). The production throw for a non-swimmer in water became `spawnWaterProblems` (checked by tests). The `respawnFloor` loop guard now continues while wet tiles remain (dry-only floors draw identically). For ETH-166: the surge's window-versus-local-ecology mismatch affects any stratum whose ecology is narrower than the deep Danger window; the Deepmaw would also fill Fathoms surge slots. Design note for ETH-137 and ETH-252: `act.tether_wander` returns a swimmer pulled outside its room to Floor-only goals, so swimmers leave the water after a chase.
- 2026-12-15: Built (b8fef44, 15de210). The Deepmaw also got codexTiers 1 / 3 / 10: under the Fathoms' placeholder cap its best spawn weight is 1.125, which the rare-lore check (ETH-150) flags; the tiers can go when ETH-252 lifts the cap. Test updates: bestiary count bound 33 to 40 and the peak line, the Vigil axeman's "hits hardest" compares only Danger under 12, the flood tests allow swimmers in water, corpse count 22 to 25. Status stays in-progress until review.
- 2026-12-15: Merged origin/m55-wave-3 (ETH-140, 9dcbdad; conflicts kept both sides: count bound 40, peak rule, corpse count 28, Greek and family lists). Verification at d321ad8: npm run check green (runSummary, workerHost and soak timed out under load and pass alone); T0 20 seeds Old Delve vs origin/m55-wave-3: 0 hash diffs, no spawn changes; Underfold smoke below in the PR. Status done; PR follows (Nate).
- 2026-12-21: Corrected the stale status to done. It merged on 2026-12-15 in [#267](https://github.com/nk3668/ethuathia/pull/267), and the index and epic already said so.
