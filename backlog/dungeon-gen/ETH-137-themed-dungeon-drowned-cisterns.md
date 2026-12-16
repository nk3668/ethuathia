---
id: ETH-137
title: "Stratum 2: The Drowned Cisterns (flooded halls, Danger 4 to 7)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-313, ETH-314, ETH-254]
created: 2026-11-23
updated: 2026-12-16
---

## Summary
Stratum 2 of The Underfold, **The Drowned Cisterns** (flooded halls (`floor.flooded`, 80x40, 15% water), floors 4 to 7, Danger 4 to 7): cut stone under a slow black tide, with ranged spitters and things that swim, built from Bogkin, Vermin and Tunnel beasts. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Sluice-eel (`e`, fast swimmer) and Basin snapper (`u`, hits hard). Mini-boss: The Sump Matron (`T`, caster boss, Flood-burst area blast; guard 3 to 4 mire toads and 1 to 2 tarn spitters).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold`: floor type flooded halls (`floor.flooded`, 80x40, 15% water), floors 4 to 7, Danger 4 to 7, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [x] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [x] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Design note (ETH-314 review): act.tether_wander sends a swimmer pulled outside its room back to Floor-only goals, so swimmers leave the water after a chase. Keep in mind when tuning this stratum's water encounters.
- ETH-314 limits this stratum's ecology to the Silt lamprey and Reedwhip by monster key (not the Floodborn family), so the Deepmaw (max Danger 21) cannot fill the return surge here.
- Sluice-eel stays distinct from the Floodborn (Nate, 2026-12-15, ETH-314 Q1 B): the eel is the pure-speed ripple with no status; the Silt lamprey (ETH-314, already in this stratum's ecology) is the bleeding latcher, and the Reedwhip the hobbling caster. Keep the eel as planned.
- Reachability (ETH-143): the check counts only a dungeon's own floors, not return-trip `depthShift` or out-of-depth boosts. With a second dungeon, decide whether those paths should count, so a monster reachable only through them is not flagged (or is, deliberately).
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 2 of 7. Page label "231b". Needs flooded halls (ETH-249). The swimmer tag comes with ETH-249.
- ETH-313 (Nate, Q4 B, 2026-12-14) already points this stratum at `floor.flooded`, so the first acceptance item is half done: only the ecology, lengths and floor numbers are left. Until this item and ETH-314 land the stratum is unbalanced: monsters cannot spawn on water yet (`newMonster` rejects any non-Floor tile, `monsters.ts`), so swimmers need that widened or an edge placement rule.

- Mini-boss placement on flooded floors (ETH-313 review): `combat/miniBoss.ts` searches only dry tiles within `POST_RADIUS` (6) of the down stairs and silently stops when it runs out of tiles, so on a flooded floor a big guard may be cut short. Check the boss guard placement here (or raise `dryPerRoom` for the boss room, or widen the search).

## Spec
(Phase 1, 2026-12-16. Numbers are provisional until the smoke run; ETH-166 and ETH-299 do the real tuning.)

### Stratum def (`src/content/underfoldStrata.ts`, `STRATUM_DROWNED_CISTERNS` only)
- Floor type stays `floor.flooded` (ETH-313). Floors 4 to 7 / Danger 4 to 7 / the 3 to 4 length already come from `DUNGEON_UNDERFOLD` (strata list, `danger.start 1, perFloor 1`), so there is nothing to change there.
- Ecology: the family keys `bogkin`, `vermin`, `tunnel_beasts` stay at 1.5 and the two Floodborn stay by monster key (`silt_lamprey`, `reedwhip`, 1.5; never the family, so the Deepmaw cannot fill the return surge). Add the page's edge spawn `moss_tender` at **0.3** (from above). `eel` and `snapper` join through the `bogkin` family key, so no extra key is needed.
- Page note: it lists `tarn_spitter` from 6, `slate_hound` from 4, `seam_crawler` from 5, `fetid_stalker` from 6. Those are Danger windows on the monster defs, which already exist, so no stratum change.
- `miniBoss`: `monster.sump_matron` with guards `monster.mire_toad` 3 to 4 and `monster.tarn_spitter` 1 to 2 (both exist, `starterMonsters.ts`, family `family.bogkin`). Hand placed, so their own Danger windows (toad max 5, spitter 6 to 12) do not matter on floor 6 or 7.
- `encounters`: none (the dungeon's Old Delve profile applies, as the page says for strata 1 to 3).
- Update the file header comment (ETH-137 now replaced in place).

### New monsters (new file `src/content/cisternMonsters.ts`, exported from `index.ts`; Bogkin family, no new family)
All names, descriptions and hints are original. Stats checked against section 8.1/8.2.
- **Sluice-eel** `monster.sluice_eel`, glyph `e` `#5fa8c9`, tags `['beast','swimmer']`, role `skirmisher`, Danger 4 / 5 / 9, weight 5, threat 4. Stats HP 8, damage 2, accuracy 1, evasion 2, armor 0, speed 120 (skirmisher: about 80% of the band-3-5 brute HP, +20 speed, +1 to 2 evasion). **No status and no bundle** (Nate 2026-12-15: the pure-speed ripple; the lamprey is the bleeder). Starts in the water through the existing swimmer placement (ETH-314). Hint (page): "A ripple against the current, a bite, and a ripple away. Fast in water, ordinary on land." Description: a lean, slate-backed eel that lives in the cistern channels; water never slows it (swimmer), it bites and slips out of reach, and on land it is just a quick, ordinary biter.
- **Basin snapper** `monster.basin_snapper`, glyph `u` `#7d8f4a`, tags `['beast']` (a wader, not a swimmer: the wade cost is its slowness), role `brute`, Danger 5 / 6 / 10, weight 4, threat 6. Stats HP 15, damage 4, accuracy 2, evasion 0, armor 1, speed 90. Deliberately hits hard (damage 4 is above the 3 to 5 band's 1 to 3, as the page says: two bites fell a fresh adventurer) with HP only a little over band. Hint (page): "It waits in the shallows with its jaw open. Two bites fell a fresh adventurer."
- **The Sump Matron** `monster.sump_matron` (in `uniqueMonsters.ts` beside the other bosses), glyph `T` with a distinct colour `#c9d86a` (the page: the Tarn spitter's letter, kept apart by colour and the boss mark), family `family.bogkin`, tags `['beast']`, role `caster`, `unique`, `handPlaced`, `boss`, `codexTiers: UNIQUE_KILL_TIERS`, Danger 5 / 7 / 11, weight 1, threat 16. Stats HP 40, damage 4, accuracy 3, evasion 0, armor 1, speed 85, mp 8 (a notch above Foreman Dunmarrow's HP 36 / damage 6 at the same depth, softer in melee because she is a caster; check at smoke). Rules like the Reliquarian: cast when a foe is in sight, melee when adjacent, otherwise approach and hold the room. Tier 3 loot comes from the existing `MINI_BOSS_LOOT_TIER` path in `combat/miniBoss.ts` and the boss mark from `boss: true` (ETH-254), so no extra work.
- **Flood-burst** `ability.m_flood_burst` in `monsterAbilities.ts` via the existing `blastAbility`: damage 5 to the nearest foe in sight and everyone within radius 2 of them, range 5, MP 4, cooldown 8 (long, so two bursts at most from MP 8 and the lesson works: break line of sight, rush her while it recharges). Tags `damage`, `area`, `ranged` (from `blastAbility`), so the ability-tag guards and tactics need no change. No new mechanic, no new status, no new event kind.
- Codex: each def's `description` and `hint` are the Codex text; the Matron uses the same unique kill tiers as the other bosses. The Matron lesson line goes in her description ("break line of sight and close while the burst recharges").

### Mini-boss guard on flooded floors (`src/sim/combat/miniBoss.ts`)
Today `stepsFrom` crosses `Terrain.Floor` only, so a 5 to 7 member group (boss + 3 to 4 toads + 1 to 2 spitters) must fit on dry tiles within 6 steps of the stairs, and a `return` silently drops the rest when it runs out. The flood step guarantees only 8 dry tiles per room (`dryPerRoom`), and pre-placed spawns, features and the stairs also take some. Proposal (Q2): let the step count pass **through** deep water but still place only on dry tiles. On a floor without water this gives identical results, so the Old Delve and the Underfold's dry floors are unchanged (T0). Plus a fallback so a short guard is never silent: if too few dry tiles remain inside the radius, take the nearest free dry tiles by steps past `POST_RADIUS`. Add a flooded-floor unit test (below).

### Scope additions (Nate, via the coordinator, 2026-12-16)
1. **Guard shortfall check.** A guard that comes up short is no longer silent. Review follow-up (2026-12-16): the first version used a module-level list in `src/sim`; it is replaced by an optional report sink, `StratumBossCtx.report`, which `planFloor` wires to a dev-only `FloorPlan.notes` array (read by tests and tools, never by the sim, a save or a hash). Every line names the dungeon, floor and seed. The hook reports a missing post (no stairs, goal, up stairs or start), a boss with no tile, and each guard kind that ran short (`N of M placed`), and then carries on with the next guard kind instead of returning. A test sweeps both dungeons' boss floors (Old Delve and Underfold, 6 seeds each, 36 bosses) through `planFloor(...).notes` and fails if any boss has fewer guards than its def's minimum or any note appears; hand-built maps prove the notes fire. The sim harness does not print shortfalls: it runs through `SimSession`, which does not expose plans, so counting them there needs plumbing that is not small (left as an idea). Gameplay and T0 are unchanged.
   - Fallback tiles (review follow-up): the extra dry tiles past the walk radius are taken only from inside the post's tether box (`postRect`, 13x13), so a fallback guard never starts outside its `homeRoom` and is not walked back by `act.tether_wander` on its first turn; they are chosen fewest steps from the post first, then nearest the boss. The boss spot also falls back to them when the radius holds no free tile.
2. **Sump Matron glyph.** `T` is the Tarn spitter's letter in her own guard, so she takes the lowercase tau `τ` (`#c9d86a`, bold crimson with the boss brackets on the map). Why `τ`: it is free (not in the reserved Greek set, the Floodborn, the Deepkin or any other def), is in both bundled Greek weights, keeps the T association for the Bogkin line, and differs in shape, so colour alone carries nothing. Capital Tau (identical to `T`) and `Ψ`/`Π`-like reserved letters were ruled out. Added to `GREEK_PROBE`, `docs/VISUAL-DESIGN.md` 4.6 and `docs/design/m55-deep.html`.

### Shallow Underfold difficulty
The Cisterns use the Old Delve's encounter profile at the same Danger numbers (floors 4 to 7 of both dungeons are Danger 4 to 7; the Underfold has no per-stratum profile until the Catacombs). The pool is narrower (family allow-list) and the floor is flooded (wading halves speed; swimmers ignore it), which is the only intended extra pressure. The Matron sits at Danger 6 to 7 against Dunmarrow's 7. Smoke compares turns, deaths per floor and the stratum 2 reach rate against the Old Delve floors 4 to 7 on the same seeds; a large gap means retuning Matron HP or snapper damage first.

### Tests
- The planned `test/content/cisterns.test.ts` was folded into `test/sim/cisterns.test.ts` (one file; the def checks are its first describe): the defs, glyphs (with font coverage in both Greek weights) and the stratum def validate; the eel has no bundle or abilities and carries `swimmer`; the snapper does not; the Matron is `unique` + `handPlaced` + `boss` with `ability.m_flood_burst` and MP; the guards and `moss_tender` at 0.3 are wired; the eel and snapper are in no Old Delve stratum pool.
- `test/sim/cisterns.test.ts` (fixed seeds, hand-built maps): (1) Flood-burst with three heroes at x = 1, 5 and 6 against a Matron at x = 9: the target (x = 6) and the hero one tile away lose HP on the burst turn and the hero five tiles away loses none; it pays 4 MP, waits out its cooldown, and is never cast with the pool empty; (2) the pond race: the eel beats an identical eel with the `swimmer` tag removed, and beats the snapper; (3) mini-boss placement on a hand-built flooded floor with the largest guard (boss + 4 toads + 2 spitters) places every member on dry tiles, in one `groupId`, inside the tether box, with no notes; a second map (a pocket walled from a hall with a water gap) forces the past-the-walk fallback and checks the same; (4) the report: a guard kind that cannot fit is noted with dungeon, floor and seed and the next kind is still tried; a floor with no post is noted; (5) generated: over 6 seeds of each dungeon's boss floors `planFloor(...).notes` is empty and every guard is at least its minimum, and over 8 Underfold seeds floor 7 holds the Matron and a full guard on dry tiles inside their `homeRoom`.
- Bound updates: `test/content/bestiary.test.ts` caps non-hand-placed monsters at 50 (now exactly 50), so eel and snapper raise it to 52 (the Matron is hand placed). ETH-252 also raises it; whoever merges second rebases. ETH-143's reachability test must pass with the new defs: the eel (4 to 9) and snapper (5 to 10) are reachable on this stratum's own floors and the Matron is hand placed, so the return-trip `depthShift` question in the Notes does not block this item (leave it open).
- `npm run check` before done.

### Files touched
`src/content/cisternMonsters.ts` (new), `src/content/uniqueMonsters.ts` (+Matron), `src/content/monsterAbilities.ts` (+Flood-burst), `src/content/index.ts` (export), `src/content/underfoldStrata.ts` (Cisterns def only), `src/content/strata.ts` (only if Q1 option A), `src/sim/combat/miniBoss.ts` (Q2), `src/sim/floors/stratum.ts` (`report` on the ctx), `src/sim/floors/dungeon.ts` and `src/sim/floorText.ts` (the dev-only `FloorPlan.notes`), `src/ui/map/theme.ts` (`GREEK_PROBE`), `docs/VISUAL-DESIGN.md`, `test/content/bestiary.test.ts` (bound), `test/sim/{cisterns,corpses,bossRally,encounters}.test.ts`, `docs/design/m55-deep.html` (mark stats final if they changed), backlog item + `backlog/INDEX.md`. No `STATE_VERSION` bump expected: only content defs and a generation tweak, no state shape change. I will ask before touching it.

### Verification plan
1. T0: `npm run sim -- --seeds 20` on the Old Delve, compared against `m55-wave-5` (`--compare`), must give 0 hash diffs. This is the check that the Bogkin allow-list leak in Q1 is closed.
2. Smoke: `npm run sim -- --seeds 20` on the Underfold with the spawn report: eel, snapper and Matron spawn; the existing Floodborn still spawn; no new stuck or turn-cap runs against the baseline; the Cisterns boss group is complete on floor 6 or 7.
3. `npm run check`.

## Questions
1. **Bogkin leaks into the Old Delve.** The Weeping Outworks and the Lampless Galleries allow the `bogkin` family key, so a Sluice-eel and Basin snapper in `family.bogkin` (the page) would spawn in the Old Delve (swimmers on dry land) and fail T0. Options: (A) keep Bogkin and add `denyTags: ['sluice_eel','basin_snapper']` to those two Old Delve strata in `strata.ts`; (B) a new family (for example Sumpkin) used only by the Cisterns and, later, the Fathoms; (C) restrict by a Danger window above the Old Delve's cap (they would be dead in the Cisterns' own floors 4 to 7, so no). Recommend **A**: page-faithful, a two-line change that does not change draw order because the denied monsters are filtered out of the pool. Side effect to know about: the Black Fathoms also allows `bogkin`, so the eel and snapper will also spawn there (probably wanted; ETH-252's call).
2. **Boss guard on flooded floors.** (A) Step count crosses deep water but placement stays on dry tiles, plus a nearest-dry fallback instead of a silent cut; (B) raise `dryPerRoom` for the boss room (a new gen knob, and the room is not known to gen); (C) place guard members in water as wading non-swimmers. Recommend **A**. ETH-252 may need the same fix: do you want me to make the change in `miniBoss.ts` and ETH-252 to rebase on it, or the reverse?
3. **Flood-burst shape.** (A) Plain `blastAbility` damage in radius 2, as the page says (no new mechanic); (B) add a status such as soaked or a knockback (new machinery, not planned). Recommend **A**. Also confirm the snapper stays a non-swimmer wader (recommend yes, so the eel stays the only fast water threat and wading still matters).

### Answers (Nate via the coordinator, 2026-12-16)
1. **Q1 A:** keep Bogkin; `denyTags: ['sluice_eel','basin_snapper']` on the two Old Delve strata that allow `bogkin` (`strata.ts`). T0 must prove the draw order is unchanged.
2. **Q2 A:** ETH-137 owns the `miniBoss.ts` change: the step count crosses deep water, placement stays on dry tiles, and a nearest-dry fallback (only on a floor that has water) replaces the silent cut. Identical on dry floors; function signatures unchanged for ETH-252 to rebase onto.
3. **Q3:** plain `blastAbility` for Flood-burst; the snapper stays a non-swimmer.

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Added a note from the M1.5/M1.6 fan-out (Nate approved).
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 2 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-14: Now depends on ETH-313 (flooded floors, split from ETH-249) and ETH-314 (the Floodborn, which join this stratum's ecology).
- 2026-12-15: ETH-313 wired `floor.flooded` into this stratum now (Nate, Q4 B); the stratum is unbalanced until this item and ETH-314 land (monsters cannot spawn on water yet).
- 2026-12-15: Replanned to M5.5 Wave 5 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 5 (lane B, branch eth-137-drowned-cisterns off m55-wave-5).
- 2026-12-16: Phase 2 built: `cisternMonsters.ts` (Sluice-eel, Basin snapper), the Sump Matron and Flood-burst, the Cisterns def (moss_tender at 0.3, mini-boss and guard), `denyTags` on the two Old Delve Bogkin strata, and `combat/miniBoss.ts` now counts steps through deep water and falls back to the nearest dry tiles on a flooded floor (placement still dry only; unchanged on dry floors). Bestiary cap 50 to 52. Awaiting verification.
- 2026-12-16: Verification (build commit 5ea01c4, repeated after the follow-ups): T0, Old Delve, 20 seeds vs m55-wave-5, 0 hash diffs and no spawn changes. Underfold smoke, 20 seeds vs m55-wave-5: victories 11 / 11, wipes 6 to 3, turn-cap runs 3 to 6, stuck events 251 to 467 (mostly one seed, 8, with 392; the baseline's seed 6 had 159), mean depth 20.05 to 19.80. Spawns per 20 seeds, all only in the Cisterns: Sluice-eel 96, Basin snapper 93, mire toad 92, tarn spitter 29, Sump Matron 20 (killed 20 of 20). The extra turn-cap runs were diagnosed: none is on a Cisterns floor; five are the ETH-320 kiter loop (hexspitting pollen-mites, wickhound, cinder-gnats: seeds 1, 5, 14, 16, 18) and seed 8 is a pickup memory loop on Ash Kilns floor 11 (the known-item memory drops enchantments, so the remembered item is wanted and the real one is not), neither involving this item's monsters. `npm run check` passes (the headless, runSummary, workerHost and soak files time out under load and pass when rerun alone).
- 2026-12-16: Review follow-ups: the shortfall list is no longer a module global (see Spec); fallback guards are taken only from inside the tether box and ordered by steps; the boss spot and later guard kinds no longer drop silently; Flood-burst and pond-race tests strengthened (three heroes with one outside radius 2; an eel without the swimmer tag); Flood-burst hint reworded; test comments and titles corrected.
- 2026-12-16: Scope additions approved by Nate: `GUARD_SHORTFALLS` signal plus a both-dungeons boss guard sweep test, and the Sump Matron's glyph changed from `T` to `τ` (see Spec).
- 2026-12-16: Done. Builder: npm run check green (headless, runSummary, workerHost, soak pass alone under load), T0 Old Delve 20 seeds 0 hash diffs vs m55-wave-5, Underfold smoke 20 seeds (see the verification line above), review follow-ups in bb424f2. Coordinator: re-verified npm run check green and T0 20/20 identical with no spawn change. All five acceptance boxes met.
