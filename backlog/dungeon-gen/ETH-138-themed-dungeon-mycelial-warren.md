---
id: ETH-138
title: "Stratum 1: The Mycelial Warren (caves, Danger 1 to 3)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-232, ETH-254]
created: 2026-11-23
updated: 2026-12-16
---

## Summary
Stratum 1 of The Underfold, **The Mycelial Warren** (caves (`floor.caves`, 72x36), floors 1 to 3, Danger 1 to 3): root tunnels lit by fungus where the floor gives under your boots, built from Vermin, Mossfolk and Fungi. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Mulch-wallow (`o`, tanky brute) and Threadlurker (`y`, binding thread ability). Mini-boss: Elder Brightcap (`F`, tanky, passive spore cloud, guard 4 to 6 spore puffs).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold`: floor type caves (`floor.caves`, 72x36), floors 1 to 3, Danger 1 to 3, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [x] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [x] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 1 of 7. Page label "231a". Needs caves (ETH-232), the skeleton (ETH-230) and the boss mark (ETH-254).

## Spec
(Phase 1, 2026-12-16. Numbers are provisional until the smoke run; ETH-166 and ETH-299 do the real tuning. Size confirmed **M**, no split.)

### Player-visible behavior
- The Underfold's first three floors become cave floors (`floor.caves`, Winding Hollows, 72x36, wide open pockets, no doors) with their own fungus-and-moss crowd: gloam rats, pit badgers, shelf beetles, ashmite swarms, mosslings, moss tenders, spore puffs, dustcaps and lantern caps, plus two new Fungi: the **Mulch-wallow** and the **Threadlurker**. No Bogkin (they belong to water).
- Floors 1 to 3 are Danger 1 to 3 (floor number = Danger; the length is fixed at 3 in `DUNGEON_UNDERFOLD`, so the boss is always on floor 3). Difficulty starts where the Old Delve's floors 1 to 3 are: same encounter profile and Danger numbers, a narrower fungus-heavy pool, and open cave pockets that favor ranged foes.
- **Mulch-wallow** (`o`): a slow heap that does not stop for blades. Tanky, no ability. **Threadlurker** (`y`): a caster whose **Binding thread** hobbles one adventurer (existing `status.hobbled`, speed x0.6) from range, cooldown 6, no damage.
- **Elder Brightcap** (`F`, boss mark), mini-boss on floor 3: no spell, tanky, with a passive spore cloud that drowses (`status.drowsy`, speed x0.75) anyone who strikes it in melee. Guard: 4 to 6 spore puffs and 1 to 2 dustcaps. Lesson: do not trade blows in the cloud; burn down the puffs and use ranged damage. Tier 3 loot (existing `MINI_BOSS_LOOT_TIER` path), Codex entry with unique kill tiers.
- Codex: each def's `description` and `hint` are its Codex text; the boss description carries the lesson. All mechanic texts already exist (hex ability and `trigger.struck` bundle), so no new log kind.

### Stratum def (`src/content/underfoldStrata.ts`, `STRATUM_MYCELIAL_WARREN` only)
- `floorType: 'floor.caves'` (replaces `underfoldPlaceholderFloorId({ w: 72, h: 36 })`; the helper import stays for the Kilns and the Court).
- Ecology keys unchanged: `allowTags: ['fungi','mossfolk','vermin']`, weights 1.5 each (closed list, no Bogkin). The new monsters join through the `fungi` key. **Edge spawns: none** (Question 3); the Cisterns already lists `moss_tender` at 0.3 from above.
- `miniBoss: { monster: 'monster.elder_brightcap', guards: [spore_puff 4 to 6, dustcap 1 to 2] }`. Hand placed, so the guards' own Danger max (4 and 7) does not matter.
- `encounters`: none (Old Delve profile, as the page says for strata 1 to 3). No `dangerCap` is set today. Update the header comment.

### New content
- New file `src/content/warrenMonsters.ts` (pattern: `cisternMonsters.ts`, `groveMonsters.ts`), exported from `src/content/index.ts`; the boss goes in `uniqueMonsters.ts` beside the other bosses.
- **Mulch-wallow** `monster.mulch_wallow`, `family.fungi`, tags `['fungus']`, glyph `o` `#8a7a52` (free among monsters; `o` is only a status glyph), role `brute`, Danger 2 / 3 / 6, weight 4, threat 3. HP 11, damage 1, accuracy 1, evasion 0, armor 2, speed 80 (page sketch). Section 8.1 band 3 to 5: HP 9 to 14, armor 1 to 2; speed 80 keeps the specialist rule (never high HP, armor and speed together). No ability, no bundle.
- **Threadlurker** `monster.threadlurker`, `family.fungi`, tags `['fungus']`, glyph `y` `#c4cfd9`, role `caster`, Danger 3 / 4 / 7, weight 4, threat 4. HP 8, damage 1, accuracy 1, evasion 0, armor 0, speed 90, mp 4 (section 8.2 caster: 65 to 80% HP, speed 80 to 100).
- **Binding thread** `ability.m_binding_thread` via the existing `hexAbility`: `status.hobbled`, 3 turns, range 4, mp 2, cooldown 6, tags `['debuff','ranged']`. No new status, no new Effect kind (the Reedwhip's Snaring lash uses the same status at range 3 and cooldown 5; different monster and stratum). Hint: "Pale threads across the passage, and the sense of a foot already caught."
- **Elder Brightcap** `monster.elder_brightcap`: `family.fungi`, tags `['fungus']`, glyph `F` `#f4e6a0` (shares the letter with the Lantern cap, apart by colour and the boss mark; Question 1), `unique`, `handPlaced`, `boss`, `codexTiers: UNIQUE_KILL_TIERS`, role `brute`, Danger 3 / 4 / 8 (Gran Hollowmoss's window), weight 1, threat 10. HP 34, damage 3, accuracy 2, evasion 0, armor 2, speed 70 (Hollowmoss: HP 30, damage 2, armor 1, speed 70 plus a healing pack; this boss trades support for armor and the cloud). Bundle: `triggers: [{ on: 'trigger.struck', adjacentOnly: true, effects: [{ kind: 'applyStatus', status: 'status.drowsy', turns: 3, to: 'other' }] }]` (Question 2).
- Corpses: all three are `fungus` (not in `NO_CORPSE_TAGS`), so they leave corpses like the dustcap and lantern cap: the corpse count in `test/sim/corpses.test.ts` goes 40 to 43, the no-corpse list is unchanged. Noted for ETH-166 (Briarfolk get food here).

### Old Delve leak (T0)
The new Fungi match the Weeping Outworks' `fungi` allow-key and would spawn in the Old Delve. Same answer as ETH-137 Q1: `denyTags: ['mulch_wallow','threadlurker']` on `STRATUM_UPPER_WORKINGS` (`strata.ts`). Denied monsters leave the pool before weights are drawn, so draw order is unchanged. The Lampless Galleries lists fungi only by key (`lantern_cap`) and no other Old Delve stratum allows `fungi`, so nothing else needs a deny. The Brightcap is hand placed, placed only by its stratum.

### Edge cases
- **Guard fits in caves:** 5 to 8 guards plus the boss around stairs at the ends of irregular pockets (often narrow throats). The ETH-137 fallback and tether box apply; the boss-guard sweep (`FloorPlan.notes`) must stay empty with a Warren boss, and the new test sweeps floor 3 of the Underfold over 8 seeds.
- Spore puffs are `sharesTile`; placement still takes one tile per member.
- The cloud fires when the Brightcap is **struck**, not when it hits: a tank that only absorbs is not slowed, and ranged or thrown attacks never trigger it (`adjacentOnly`).
- Return trip: the surge's Danger-window draw uses the same ecology, so the new Fungi may appear there. ETH-143's `depthShift` question stays open as ETH-137 left it.
- Reachability (ETH-143): Mulch-wallow (2 to 6) and Threadlurker (3 to 7) on Warren floors 2 and 3; the Brightcap through `miniBoss`.

### Affected systems and files
`src/content/warrenMonsters.ts` (new), `uniqueMonsters.ts` (+Brightcap), `index.ts` (export), `underfoldStrata.ts` (Warren def only), `strata.ts` (`denyTags` on the Outworks only), `test/content/bestiary.test.ts` (count bound 57 to 59), `test/sim/corpses.test.ts` (40 to 43), `test/sim/underfold.test.ts` (only if it pins the Warren floor type), `docs/design/m55-deep.html` and `docs/design/README.md` (only where a number departs; artifact copy with it), this item and `backlog/INDEX.md`. ETH-253 edits `underfoldStrata.ts`, the bestiary bound and its INDEX row too: expected, the second to merge rebases and keeps both.

### Save impact
Content ids only (monster, ability and unique ids); no `RunState` field, no new status, no new stratum id. `STATE_VERSION` stays **58**; I will ask before any bump. A run already standing in the Warren keeps its generated floors (floors are made lazily); later floors use caves.

### Tests (fixed seeds, hand-built maps)
- `test/sim/warren.test.ts` (new; def checks first, as the Cisterns did): defs validate; glyph letters and colours distinct from the Lantern cap; Mulch-wallow has no ability or bundle, armor 2, speed 80; Threadlurker carries `ability.m_binding_thread` and mp; the Brightcap is `unique` + `handPlaced` + `boss` with the `trigger.struck` bundle; stratum def wired (floor `floor.caves`, guard counts, no Bogkin, no edge keys); the new Fungi are in no Old Delve stratum pool at Danger 1 to 12.
- Behavior on hand-built rooms: (1) Binding thread hobbles the nearest hero in range 4, costs 2 MP, waits out cooldown 6, never casts with an empty pool; (2) a hero striking the Brightcap in melee gets `status.drowsy` 3 turns, a ranged strike does not, and being hit without striking back does not; (3) generated Warren floor 3 over 8 seeds: one Brightcap, 4 to 6 puffs, 1 to 2 dustcaps, one `groupId`, inside the tether box, `planFloor(...).notes` empty, tier 3 loot and the boss mark (as the Reliquarian test).
- Bound and list updates above. `npm run check` before done; ETH-143 reachability and the section 11.6 guards (Codex discoverability, `combat.abilities` and ability-tag invariants) pass with no new guard type.

### T0 plan (Old Delve identical)
`npm run sim -- --seeds 20` on the Old Delve with `--compare` against `m55-wave-6`: 0 hash diffs, no spawn changes. This proves `denyTags` closes the Fungi leak. Run it again after rebasing on ETH-253.

### Underfold smoke plan
`npm run sim -- --seeds 20` on the Underfold against `m55-wave-6` with the spawn report: Mulch-wallow and Threadlurker spawn only on Warren floors 2 and 3; the Brightcap spawns on floor 3 with a full guard on every seed; no new stuck or turn-cap runs on Warren floors. Compare turns, deaths per floor and the stratum 1 reach rate to Old Delve floors 1 to 3 on the same seeds; a large gap means retuning Brightcap HP or the guard first. Count the known ETH-320 kiter loop and ETH-319 pickup loop runs separately so they are not blamed on this item.

### Peer-review priority
**Medium** (confirmed). Meets Medium: new content with one new ability and one mini-boss on existing engines (hex ability, `trigger.struck` bundle, the stratum `miniBoss` hook). Meets none of the High list: no RNG-stream change beyond the filtered Old Delve pool (proven by T0), no save change, no shared engine or type change, no hidden state, no economy value, and only two count bounds change in existing tests. It becomes High only if the Outworks `denyTags` fail T0 (a draw-order change). Same level as ETH-137.

## Questions for Nate
1. **Elder Brightcap glyph.** The page gives it `F`, which the Lantern cap also uses (Danger 3+, so both can be on floor 3). Options: (A) `F` with a distinct colour and the boss brackets, as the page says; (B) a free Greek capital (needs the font and reservation checks, as the Sump Matron's tau did); (C) keep `F` and change the Lantern cap (an existing Old Delve monster, breaks T0, not advised). Recommend **A**: the Lantern cap is a lone small caster, the boss stands in a crowd of puffs, and the boss mark already reads bold with brackets. B is the fallback if the smoke or first look shows confusion.
2. **Spore cloud shape.** Page: a bundle that applies drowsy to whoever fights it in melee. Options: (A) `trigger.struck`, adjacent only: whoever hits it in melee is drowsed 3 turns; (B) struck plus `trigger.hit`, so the tank it hits is drowsed too; (C) a real cloud zone around it (zone engine, tile ticks). Recommend **A**: no new machinery, matches the lesson ("do not trade blows"), and rewards ranged and fire parties. B is much harsher at Danger 3 for a fresh party; C is a bigger build with pathing side effects.
3. **Edge spawns for the Warren.** The criterion mentions edge spawns at 0.3, but the Warren is the top stratum (nothing above) and the page lists none from below. Options: (A) none, a closed list of three families; (B) a foreshadow of the Cisterns at 0.3, such as `mire_toad` (its Danger window starts at 4, so it could not spawn on floors 1 to 3 anyway); (C) a Floodborn (swimmers, no water here: pointless). Recommend **A**: matches the page ("No Bogkin: they belong to water"), and B or C could not spawn at Danger 1 to 3.
4. **How hard is the first boss?** Elder Brightcap at Danger 3 / 4 / 8 sits where Gran Hollowmoss is in the Old Delve. Options: (A) HP 34, damage 3, armor 2, speed 70, guard 4 to 6 puffs and 1 to 2 dustcaps as the page says (about Hollowmoss tier); (B) softer, HP 28 and damage 2; (C) harder, HP 40 and 2 to 3 dustcaps, a real first wall for parties that have beaten the Old Delve. Recommend **A**: the stratum is meant to start at similar difficulty, and the smoke against Old Delve floors 1 to 3 will show if it is off before ETH-166 tunes.

### Answers (Nate via the coordinator, 2026-12-16)
1. **Q1 B:** the Brightcap takes a free Greek capital instead of `F`. Built as `Ω` (capital omega, both weights, added to `GREEK_PROBE`, `docs/VISUAL-DESIGN.md` 4.6 and the page). It is the only unused capital that is not a Latin look-alike; its small form `ω` is the Wickhound's, a different size and shape on a deep Deepkin that never shares a floor with the Warren.
2. **Q2 A:** drowsy only when struck in melee (`trigger.struck`, `adjacentOnly`).
3. **Q3 B (against my recommendation):** a Cisterns foreshadow edge spawn at 0.3. Correction to my spec: the `mire_toad` Danger window is **1 to 5** (not 4 to 5), so it can already spawn on floors 1 to 3; built as `mire_toad` in `allowTags` and `mire_toad: 0.3` in `tagWeights`, by monster key (no other Bogkin leaks in). No new mechanism; the Old Delve and the Cisterns are untouched.
4. **Q4 A:** HP 34 as specced.
Also from Nate: the spore puffs stay super weak, so **ETH-166: do not buff the spore puff** (HP 3, damage 0). The unused `floor.underfold_72x36` placeholder size is dropped from `UNDERFOLD_PLACEHOLDER_SIZES` (nothing else used it; the area-scaled cap test still holds because `floor.caves` is also 72x36).

5. **Threadlurker Danger (Nate, after the Phase 2 smoke showed 0 spawns): B.** Danger 2 / 3 / 7 instead of the page's 3 / 4 / 7, so it appears on floors 2 and 3 like the Mulch-wallow. Def, tests and the page's Danger column updated.

6. **Threadlurker role (Nate, 2026-12-16): A.** A caster could not spawn on a Danger 1 to 3 floor (no squad with a caster slot opens below Danger 4, so even Danger 2/3/7 gave 0 spawns). It is now a `skirmisher` (squad.solo_scout spawns from Danger 1) with its own rules (hex_foe when a foe is visible and the thread is ready, attack adjacent, approach, wander), Danger 2/3/7 kept. The shared rule lists are unchanged. Result: 29 spawns in 20 seeds on floors 2 and 3, and 23 Binding thread casts in a 6000-step run per seed.
7. **mire_toad edge spawn (Nate): keep as built at 0.3.** The toad is a `caster` (Danger 1 to 5), and no squad blueprint with a caster slot is allowed below Danger 4, so like the Dustcap and Lantern cap it cannot spawn naturally on Warren floors yet (the smoke counted 0 on floors 1 to 3). It starts appearing once ETH-326 (casters on Danger 1 to 3 floors) lands; no Warren change is needed then.

### Pitches (optional thematic ideas; not in scope)
- **Soft footing:** a "spore bed" terrain that slows like shallow water on some cave pockets, giving the Warren a signature beyond its monsters (the page says caves add no terrain on purpose, so this would be its own `idea` item).
- **Glow-light reach:** fungus-lit pockets give a small extra sight range, a counterpart to the Gloom Omen later (only sensible with M6).
- **Brightcap drop:** a spore-lined cloak as a Warren-exclusive item for ETH-294 (dungeon-exclusive gear) to consider.

### Off-story notes (not filed or fixed)
- Once the Warren leaves `underfoldPlaceholderFloorId({ w: 72, h: 36 })`, the `floor.underfold_72x36` placeholder is unused; ETH-248 already deletes leftovers, so drop that size from `UNDERFOLD_PLACEHOLDER_SIZES` then.
- The Brightcap lesson "burn down the puffs" is trivially short for any area attacker (a puff has 3 HP and no corpse); ETH-166 may want to look.
- Every future Fungi def needs a `denyTags` entry on the Outworks, because the Old Delve allows the whole family key: a recurring cost of the family-key design (same shape as the Bogkin deny in ETH-137).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 1 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-15: Replanned to M5.5 Wave 6 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 6 with ETH-253 (lane B, branch eth-138-mycelial-warren off m55-wave-6, worktree .claude/worktrees/eth-138).
- 2026-12-16: Spec written (Phase 1, builder): scope, stats, T0 and smoke plans, 4 open questions for Nate, peer-review priority Medium. Awaiting Nate's answers before building.
- 2026-12-16: Nate answered the questions (see Answers: Q1 B, Q2 A, Q3 B, Q4 A) and approved the spec; spore puffs stay weak (note for ETH-166); the 72x36 placeholder dropped. Phase 2 started.
- 2026-12-16: Phase 2 built (410ee57, 190d576): warrenMonsters.ts (Mulch-wallow, Threadlurker, Binding thread), the Elder Brightcap (glyph Omega), the Warren def (floor.caves, guard, mire_toad edge at 0.3), denyTags on the Outworks, bestiary bound 57 to 59, corpse count 40 to 43, boss-list test, test/sim/warren.test.ts. T0 (Old Delve, 20 seeds vs m55-wave-6): 0 hash diffs, no spawn changes. Underfold smoke (20 seeds vs m55-wave-6): victories 14 to 15, wipes 5 to 5, turn-cap runs 1 to 0, runs with stuck 19 to 18, stuck events 493 to 119, mean depth 20.00 to 20.05, floor 3+ reach 100 percent, no run ended above floor 7. Spawns: Brightcap 20 (every seed), Mulch-wallow 38, spore puff 104 to 214 (guards), dustcap 0 to 32 (mostly guards). Threadlurker: 0 spawns in 20 seeds (a caster has no squad open below Danger 4): open question for Nate.
- 2026-12-16: Review follow-ups (fresh-context review, no important findings; the diff has no src/sim change): the Brightcap cloud text now says "from an adjacent tile" (bundleText and the boss description) because the gate is adjacency, not the weapon, with a test pinning a point-blank shooter; a refresh test (two strikes leave one drowsy at 3 turns or less); the Binding thread hint reworded apart from the Threadlurker hint; the far case commented as the adjacency gate; the page lists the mire_toad foreshadow. Threadlurker Danger window held at 3/4/7 pending Nate (A/B/C). npm run check green (290 files), T0 20 seeds 0 hash diffs.
- 2026-12-16: Nate chose B for the Threadlurker: Danger 2 / 3 / 7 (was 3 / 4 / 7), so it spawns on floors 2 and 3. Def, tests and the page updated; the Phase 2 smoke showed 0 Threadlurker spawns (see the next entries).
- 2026-12-16: Threadlurker made a skirmisher with its own rules (Nate, A); smoke vs m55-wave-6, Underfold 20 seeds: Threadlurker 29 spawns (floor 2: 11, floor 3: 12 in the initial population count, floor 1: 0), victories 14 to 16, wipes 5 to 4, turn-cap runs 1 to 0, stuck events 498 to 125, mean depth 20.00 to 20.85, shallowest run ended on floor 10 so no deaths on floors 1 to 3.
- 2026-12-16: Merged origin/m55-wave-6 (ETH-253, #276): kept both sides in index.ts, the bestiary bound (63), corpse count (47) and the boss list. Verification on the merged tree: npm run check green (3601 tests), T0 Old Delve 20 seeds vs m55-wave-6: 0 hash diffs, no spawn changes. Fresh review: no important findings, minors fixed in 1a10090. Done: PR into m55-wave-6; peer-review priority Medium; Nate waived the peer review and approved the merge.
- 2026-12-16: Merged into m55-wave-6 as #277 (94d07ae). Nate waived the outside peer review (Medium) and gave the go-ahead.
- 2026-12-16: Wave 6 closed (ETH-253 #276, ETH-138 #277). Next: M5.5 Wave 7 = ETH-319 + ETH-323.
