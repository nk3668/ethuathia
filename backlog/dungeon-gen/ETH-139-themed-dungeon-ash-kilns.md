---
id: ETH-139
title: "Stratum 3: The Ash Kilns (fortress, Danger 7 to 11)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-250, ETH-254]
created: 2026-11-23
updated: 2026-12-17
---

## Summary
Stratum 3 of The Underfold, **The Ash Kilns** (fortress (`floor.fortress`, 88x44), floors 7 to 11, Danger 7 to 11): smelting cells joined by iron doors, the first place where armor matters in cramped rooms, built from Delvers, Constructs and Giants. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Kiln-stoker (`N`, tanky brute) and Cinder-flue (`O`, Gout of cinders area burn). Mini-boss: Kilnmaster Orsolt (`D`, hits very hard, emboldened while any flue lives; guard 2 flues, 1 to 2 stokers, 1 clinker automaton).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold`: floor type fortress (`floor.fortress`, 88x44), floors 7 to 11, Danger 7 to 11, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [x] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [x] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 3 of 7. Page label "231c". Needs the fortress (ETH-250).
- Edge spawn (ETH-140, Nate 2026-12-15): when `kiln_stoker` lands here, add it to the Salt Catacombs ecology (`STRATUM_SALT_CATACOMBS` in `src/content/underfoldStrata.ts`: `allowTags` and `tagWeights` 0.3), as the design page lists it as an edge spawn from above.

## Spec
Drafted 2026-12-17 (phase 1, no code). Numbers marked (mine) are provisional; ETH-166 and ETH-299 do the real tuning. Items marked Q# wait on the Questions below.

### Size
**Confirm M, no split.** Two monsters, one unique and one small engine step (a trigger that holds only while a group mate lives). No new family: the page's Kilns draw on the Old Delve's `delvers`, `constructs` and `giants` (verified: those families hold exactly the page's list, sapper 5-10, pickman 5-10, gloomchanter 6-12, clinker 6-11, brace 6-11, cavern brute 7-99, basalt giant 8-16, plus the handPlaced Ethan and Dunmarrow). One lane, one worktree.

### Player-visible behavior
- The Underfold's third stratum, **The Ash Kilns**, becomes a cellblock fortress: `floor.fortress` (88x44, 26 cells of 3x3 to 6x5, doors on 90% of mouths, a 14x8 keep with the stairs down; `src/content/floors.ts`, exists from ETH-250). Floors 7 to 11 (length 3 to 4, so Danger 7 to 9 up to 8 to 11), Old Delve encounter profile (the page gives deep profiles from stratum 4 on).
- Two new monsters join the three existing families: **Kiln-stoker** (`N`, a tanky delver brute with no ability) and **Cinder-flue** (`O`, a construct caster that lays **Gout of cinders**, a small patch of fire that burns whoever stands in it). The party meets the delvers, the clinker and brace, cavern brutes from Danger 7 and basalt giants from 8 beside them.
- Mini-boss **Kilnmaster Orsolt** (`D` with the boss mark, shares the letter with Foreman Dunmarrow) stands at the stairs down of the stratum's last floor with 2 Cinder-flues, 1 to 2 Kiln-stokers and 1 Clinker automaton. No spell. While any of his own flues lives he is fed by the great kiln and hits harder (Q1); kill the flues first.
- The Salt Catacombs gains `kiln_stoker` as a 0.3 edge spawn from above (Notes, Nate 2026-12-15).
- Codex: both monsters, Orsolt (unique kill tiers), and the new status if Q1 picks one, each with hint, description, tiers (1/3/10 for the two, `UNIQUE_KILL_TIERS` for Orsolt). Log lines come from the engines (the zone cast and burning ticks; the Orsolt status line, see the log note below). The AI trace on the flue reads "laying a cloud" through `act.lay_zone`.

### Stratum def (`src/content/underfoldStrata.ts`, `STRATUM_ASH_KILNS` and one line in `STRATUM_SALT_CATACOMBS`)
- `floorType: 'floor.fortress'` (replaces `underfoldPlaceholderFloorId({ w: 88, h: 44 })`; that import drops from the file, and the 88x44 placeholder stays in `floors.ts` for ETH-248 to delete).
- `ecology`: `allowTags: ['delvers', 'constructs', 'giants']`, weights 1.5 each (unchanged; the new defs join through their family keys). No edge spawns from above or below: the page lists none for the Kilns, and the Cisterns (`moss_tender`) and Catacombs (`basalt_giant`) already point at it. Closed list, no `dangerCap`.
- `miniBoss`: `monster.kilnmaster_orsolt`, guards `cinder_flue` 2/2, `kiln_stoker` 1/2, `clinker_automaton` 1/1.
- `encounters`: none (Old Delve profile).
- Salt Catacombs: add `kiln_stoker` to `allowTags` and `tagWeights` at 0.3 and fix its header comment (the "joins when ETH-139 builds it" clause). Danger 10 there is thin (ETH-140 flagged it), and the stoker (7-13) helps at Danger 10 to 13.
- Header comment of the file: the Kilns are no longer a placeholder.
- **Old Delve leak (T0).** `STRATUM_MIDDLE_WORKINGS` allows `delvers` and `constructs` by family, so the new stoker (Danger 7-13) and flue (8-13) would spawn in the Lampless Galleries' deepest floors. Same fix as ETH-137/138: `denyTags: ['sluice_eel', 'basin_snapper', 'kiln_stoker', 'cinder_flue']` on `STRATUM_MIDDLE_WORKINGS` (`src/content/strata.ts`). Denied defs leave the pool before weights are drawn, so draw order is unchanged. `STRATUM_LOWER_WORKINGS` takes `giants` and constructs by monster key, so neither new def leaks there. The return-trip surge and respawns use the floor ecology, not `allDefs`, so they follow the deny. OOD (`computeOodDanger`) tests the dungeon-level ecology only; the T0 run will confirm it does not flip.

### New monsters (`src/content/kilnMonsters.ts`, new, exported from `src/content/index.ts`; DIFFICULTY_PHILOSOPHY 8.1/8.2)
| Monster | Glyph | Family, role | Danger min / peak / max | HP / dmg / acc / ev / arm / spd / mp | Ability |
|---|---|---|---|---|---|
| Kiln-stoker | `N` (#d9824a, mine) | delvers, brute, `small_folk`, `sharesTile` no | 7 / 9 / 13 | 22 / 3 / 2 / 0 / 3 / 85 / - | none |
| Cinder-flue | `O` (#e07b39, mine) | constructs, caster, `construct`, `restless` | 8 / 9 / 13 | 16 / 1 / 2 / 0 / 2 / 80 / 6 | `ability.m_gout_of_cinders` |

- Stats are the page's (HP, damage, armor, speed, Danger band), checked against 8.1/8.2: Danger 6-8 brute is HP 16-24, dmg 3-4, arm 1-2, spd 95-105; the stoker is the "specialist" trade (arm 3 over the band, spd 85 under it, no evasion). The flue is a caster at 65-80% of a brute's HP (16 of ~22) and spd 80-100. Neither is high HP, armor, evasion and speed together. Mine: accuracy 2 and evasion 0 on both, weight 4 (stoker) and 3 (flue), threat 8 and 8, mp 6 (two gouts, MP never regenerates).
- Flue tags: `construct`, `restless: true` (like the clinker and the brace: no corpse). Stoker: `small_folk` (living, leaves a corpse). Flue gets no `statusResist` bundle (the clinker and brace have +50): a caster that a stun can stop is the lesson's fair counter. Say so if you want it.
- Glyphs: `N` and `O` are free among monster glyphs (verified by grep: only `D` is taken, by Dunmarrow, and the boss mark tells them apart as with `F` and `Z`). `O` is a status badge glyph today (a status badge, not a monster); a content test (as in `hollowCourt.test.ts` "unique glyphs") will confirm.
- **Spawnability (checked against source, not assumed).** `monsterWeightAt` needs the Danger band and `ecologyMatches`; the Kilns ecology draws from the family keys, so both match. Drawable per Danger on the stratum: Danger 7: sapper, pickman, gloomchanter, clinker, brace, cavern brute, stoker (7); 8-10 add the basalt giant and the flue (9); Danger 11: gloomchanter, clinker, brace, cavern brute, basalt giant, stoker, flue (7). All five roles needed by squads: brute, caster (sapper, flue), support (gloomchanter) are present; the pool has no swarm and no skirmisher, as in the Catacombs and the Court, which the squad generator already handles. The bestiary test's per-stratum drawable floor (`MIN_DRAWABLE_PER_DANGER`) and `tools/content-reachability.ts` (ETH-143) will fail loudly if either def is unreachable. Caster-slot squads only open at Danger 4 and up, so the flue draws from Danger 8 as the page says. The page's one risk (ETH-138's mulch-wallow that never spawned) came from a role with no squad slot; both of these roles are in the stock blueprints.

### Cinder-flue ability: Gout of cinders
- `ability.m_gout_of_cinders` through the existing `zoneAbility` (a tile cloud on foes, ETH-140; the Thornsower is the precedent for a caster with a zone): `zoneName: 'Cinders'`, `status: 'status.burning'`, `statusTurns: 2`, `range: 5`, `radius: 1`, `turns: 4`, `mp: 3`, `cooldown: 5` (page: cooldown 5, MP; the rest mine). `status.burning` already exists (2 HP at the start of each turn, refresh). A patch of 9 tiles that lasts 4 turns and burns for 2 more after leaving; adventurers already step out of harmful zones (`cond.in_harmful_zone` / `act.leave_zone`), so it moves the party rather than traps it. "A burn is not a bolt": no direct damage.
- Rules: `[{ cond.enemy_visible -> act.lay_zone }, ...CASTER_RULES]` exactly as the Thornsower: lay the patch first, then back away, attack, keep distance. Role `caster`, `abilities: ['ability.m_gout_of_cinders']`. `isZoneAbility` and the `act.lay_zone` Codex behavior line already cover it; `roleAbilityProblems` accepts a zone on a caster (the Thornsower passes it).
- No new Effect kind, so the 11.6 potency guard is untouched.

### The mini-boss: Kilnmaster Orsolt (`src/content/uniqueMonsters.ts`, appended)
- `monster.kilnmaster_orsolt`: family delvers, tags `small_folk`, glyph `D` #e8c27a (shares the letter with Dunmarrow; page: "Dunmarrow's letter"), `unique`, `boss`, `handPlaced`, `codexTiers: UNIQUE_KILL_TIERS`, role `brute`, no ability. Danger 9 / 10 / 11 (the last floor of the stratum is depth 9 to 11 in 3-to-4-floor layouts; hand placed, so the band only matters for the Codex and reachability), weight 1.
- Stats (mine): HP 64, damage 9, accuracy 3, evasion 0, armor 4, speed 85, threat 26. "Hits very hard" against the stratum's stoker (dmg 3) and the Dunmarrow (6, Danger 5-7) and Reliquarian (6, Danger 12-16): 9 plus the fed bonus. About 3x the stoker's HP; Vigil-Keeper is 70/5/arm 5 at Danger 8 to 14. Q3.
- Guard: 2 `cinder_flue`, 1 to 2 `kiln_stoker`, 1 `clinker_automaton` (page). Min 1 and max 2 on the stoker is the only varying count (`stratum.miniBoss.guards` accepts a range, as the Warren's does).
- Tier 3 loot from the existing `MINI_BOSS_LOOT_TIER` hook (asserted in a test, no code). Boss mark and the `combat.uniques` / unique-once guard need nothing new.
- Placement: the stairs down of a fortress floor are in the 14x8 keep, so `postAnchor()` in `src/sim/combat/miniBoss.ts` finds a roomy hall (the same reason ETH-253's last-floor risk does not apply: the Kilns' last floor still has stairs down). I will sweep 40 seeds for the boss and all guards, reporting any `FloorPlan.notes` shortfall. If any seed comes up short the fix would be in `miniBoss.ts`, a shared file: I will stop and ask before touching it.
- **Fed by the great kiln (the "emboldened while any flue lives" mechanic).** A generic trigger condition, in the same shape as ETH-251's `Trigger.unlessStatus`: `Trigger.whileGroupAlive?: readonly string[]` (monster def ids). The trigger runs only while a living entity of one of those defs shares the holder's `groupId` and floor. Orsolt's bundle: `trigger.turn_start`, `whileGroupAlive: ['monster.cinder_flue']`, applying the status (Q1) to self for 2 turns (refreshed each turn, so it ends within 2 turns of the last flue dying). Q2 for the group scope.
  - Files: `src/content/bundles.ts` (type, zod schema `z.array(z.string().min(1)).min(1)`, `bundleRefs` monster ref so a dangling id fails validation), `src/sim/stats/effects.ts` (`fireTrigger`: skip when the group check fails), `src/ui/codex/bundleText.ts` ("only while a Cinder-flue of its group lives"), `test/content/kilnMonsters.test.ts` (schema, refs). One localized check on a path that already runs every monster turn; no new state, the scan is over `state.entities` of the holder's floor and only for triggers that carry the field.
  - Log noise: a refresh each turn would print "Orsolt is Emboldened (refreshed)" every turn. I will check `APPLIED_TAIL` for the refresh mode and, if it prints, suppress the line for a self-applied refresh from the holder's own bundle trigger (UI log text only, no sim change). Fallback: `unlessStatus` on the same status with a 3-turn duration (a "Stoked" line every 3 turns, up to 2 turns of lag after the last flue).
- Codex description carries the lesson: "kill the flues first or face a faster, harder Orsolt" (page).

### Files touched
`src/content/{kilnMonsters.ts (new), uniqueMonsters.ts, monsterAbilities.ts, statuses.ts (only if Q1 picks a new status), bundles.ts, strata.ts (the deny), underfoldStrata.ts, index.ts}`, `src/sim/stats/effects.ts`, `src/ui/codex/bundleText.ts`, `src/ui/shell/logText/stats.ts` (only if the refresh line needs muting), `docs/design/m55-deep.html` + `docs/design/README.md` index entry and `docs/VISUAL-DESIGN.md` section 4.6 glyph table if it lists `N`/`O` (notes: stat table, Orsolt numbers, the fed mechanic, and the "faster" wording if Q1 changes it), `backlog/INDEX.md` (my row only), this file.

### Save impact
**None expected, no `STATE_VERSION` bump (currently 58).** New defs are content keyed by id; the trigger field is content; no new `RunState` field. I will stop and ask if a bump turns up.

### Tests (fixed seeds, hand-built maps)
- `test/content/kilnMonsters.test.ts` (new, modeled on `hollowCourt.test.ts`): the two defs (family, role, Danger, the page's stats, hint and description lengths, default tiers, glyph free and unique, flue ability is the zone with burning, MP and cooldown); the stratum (floor type `floor.fortress` at 88x44, exact ecology, guards 2/1-2/1, no placeholders, no `dangerCap`); drawable count at each Danger 7 to 11 is at least 4 and both new defs are drawable; Orsolt (handPlaced, unique, boss, tier 3 via the hook, tiers `UNIQUE_KILL_TIERS`, bundle trigger shape, the glyph shared with Dunmarrow); `Trigger.whileGroupAlive` schema (rejects empty list) and refs (dangling monster id); the Catacombs edge (`kiln_stoker` 0.3, drawable from Danger 10 there, not below 7); the Old Delve deny (`monstersForDanger(7..11, MIDDLE_WORKINGS.ecology)` holds neither new def; Lower Workings neither).
- `test/sim/ashKilns.test.ts` (new, `withoutClassAbilities()`, `monsters: false`, hand-built map): (a) a flue with a foe in sight lays Gout of cinders on the tile that catches the most adventurers, the zone puts `status.burning` on each adventurer inside each turn, it does not lay a second while the cooldown runs and it falls back to melee with no MP; the trace names `act.lay_zone`; (b) Orsolt gains the fed status while a flue of his group lives and loses it within its duration of the last flue's death; a flue from another group (or on another floor, Q2) does not feed him; the status never appears on the boss alone; (c) the stoker takes less from a blade than a pickman (armor 3 against 0) in a fixed damage roll; (d) 40-seed sweep: the last Kilns floor on `floor.fortress` places Orsolt and all 4 to 5 guards in one group with no shortfall and tier 3 loot; the first stratum floor is 88x44 with 26+1 rooms; (e) Old Delve guard: a hand-built Lampless Galleries floor at Danger 8 never draws a stoker or a flue.
- Changed tests: `test/content/saltCatacombs.test.ts` (exact ecology gains `kiln_stoker`), `test/sim/underfold.test.ts` / `test/content/placeholders.test.ts` if they pin the Kilns' placeholder floor (checked: grep finds no reference to the Kilns in `test/`, so only an ecology line may change), `test/sim/corpses.test.ts` (the no-corpse list gains the flue; the stoker leaves a corpse), `test/content/bestiary.test.ts` only if a count moved (the old cap is gone, ETH-321).
- Guards (ARCHITECTURE 11.6): no new `Effect` kind; a new status (Q1 C) passes the `STATUSES.all()` sweep; the Codex discoverability sweep, the reachability check (ETH-143) and unique-once pick up the new defs; the new `Trigger` field gets a schema and a ref test as `unlessStatus` did.

### T0 and smoke plan
1. `npm run sim -- --seeds 20 --compare m55-wave-10` (Old Delve default): expect 0 state-hash diffs. None of the new defs is reachable in the Old Delve (the deny line), no shared rule list changes, and the trigger field is inert on every existing bundle. Any diff means a leak: find it before going on.
2. Underfold smoke: 20 seeds, `--dungeon underfold --party 2`, scratch files prefixed `e139-`, against the base: victories, wipes, turn caps and stuck events next to the base (the known seeds 3, 8, 10, 17 from ETH-319/320); spawn report shows stoker, flue and Orsolt spawn, the flue casts at least once, Orsolt appears on every run that reaches the stratum's last floor. No balance claim; ETH-166 and ETH-299 tune.
3. `npm run check` (includes the ETH-143 reachability and validation tests).

### Peer-review priority (planned: Medium; proposing High)
Medium because it adds content on existing engines (a boss, an ability reuse). **High** on the published diff if the new `Trigger.whileGroupAlive` goes in: a shared engine type (`Bundle` schema and `fireTrigger`) that later items may build on, and a deny list on an Old Delve stratum whose hash must stay identical. The trigger and the deny line are the parts a second harness should read first.

### Off-story notes (not filed)
- The page's Orsolt lesson says "faster, harder", but `status.emboldened` is only +1 accuracy and +1 damage (`statuses.ts`). Q1.
- `tagWeights` use `delvers: 1.5` etc., so the new stoker (weight 4) is one of seven drawable at Danger 7: about 1 in 6 of the Kilns' draws before the family weight. ETH-166 tunes.

## Questions
1. **What does "emboldened while any flue lives" give Orsolt?** The page says emboldened and "a faster, harder Orsolt"; `status.emboldened` is only +1 accuracy and +1 damage (no speed), which on a 9-damage boss is barely a change.
   - A. The existing `status.emboldened`, as the page says: no new status; the effect is small and the lesson soft ("harder" by 1, never "faster").
   - B. Emboldened and `status.hasted` together from one trigger (two effects): no new status; hasted is x1.5 speed, so a fed Orsolt acts at about 127 speed with +1 damage, which is a hard check ("kill the flues first" is a real order).
   - C. A new status **Stoked** ("fed by the great kiln"): +3 damage and speed x1.2 (mine), clear Codex text and a log line of its own. Costs about 20 lines and a status def; the tooltip then says exactly what the lesson says.
   - Recommendation: **C**. B is the right force but x1.5 speed on a 64 HP boss that hits for 12 is a wall for a Danger 9 to 11 party; A does not teach the lesson. C keeps the page's intent (flue-gated buff) and is tunable by ETH-166. I would update the page's "emboldened" wording to match.
2. **Which flues feed him?**
   - A. Only his own guard: a living `cinder_flue` that shares Orsolt's `groupId`. The party can see and kill them, and a flue patrolling elsewhere on the floor never props him up.
   - B. Any living flue on his floor: simpler to say ("while any flue lives"), but a stray flue from a room patrol would keep him fed after the guard is dead.
   - Recommendation: **A**. It is what the guard is for, and it matches the page's "kill the flues first" (the ones around him). The Codex text says "his flues".
3. **Orsolt's numbers.** The page says only "huge armored delver, hits very hard".
   - A. 64 / 9 / arm 4 / spd 85, Danger 9 to 11 (mine): about 3x the stoker's HP and 3x its damage, in line with Dunmarrow at 36 / 6 and the Vigil-Keeper at 70 / 5.
   - B. Lighter, 52 / 8 / arm 3 / spd 90, expecting ETH-166 to raise it.
   - C. Heavier, 80 / 11 / arm 5 / spd 80.
   - Recommendation: **A**, a first guess like every boss before it; the fed bonus adds to it, so I would not start heavier.

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 3 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-15: Replanned to M5.5 Wave 8 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 10, was Wave 8 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 10 (branch `eth-139-ash-kilns` from `m55-wave-10`).
- 2026-12-17: Spec written (phase 1, no code): size confirmed M, no split; three questions for Nate (what the fed Orsolt gets, which flues feed him, Orsolt's numbers); peer-review priority Medium planned, High proposed with the new `Trigger.whileGroupAlive`. Findings: the new stoker and flue would leak into the Old Delve's Lampless Galleries through the `delvers` and `constructs` family keys, so `STRATUM_MIDDLE_WORKINGS` needs `denyTags` (as ETH-137/138); `status.emboldened` has no speed bonus, so the page's "faster, harder" needs Q1.
- 2026-12-17: Nate answered: Q1 C (new status Stoked: +3 damage, speed x1.2; ETH-331, Wave 12 speed-effects design, may fold it into a shared speed effect later), Q2 A (only flues sharing Orsolt's groupId), Q3 A (64 / 9 / arm 4 / spd 85, Danger 9 to 11); approved the generic `Trigger.whileGroupAlive`, the log-noise mute, the Middle Workings deny and the Catacombs stoker edge. Page wording updated in `docs/design/m55-deep.html` (the claude.ai artifact still needs a republish of the same text).
- 2026-12-17: Built (local commits only). Deviation from the spec: the log mute is in the sim, not UI text: `EffectCtx.fromTurnTrigger` plus `applyStatus(..., quietRefresh)` skip the `statusApplied` event on a plain refresh a holder's own turn-start or turn-end trigger applies to itself; the first application and the expiry still log (tested). Existing bundles are unaffected (no existing trigger self-applies on a turn trigger). Tests: `test/content/ashKilns.test.ts`, `test/sim/ashKilns.test.ts` (Gout zone, Stoked on and off as flues die, other-group flue, Old Delve deny over 6 seeds, 40-seed last-Kilns-floor sweep with no `planFloor` shortfall, so `miniBoss.ts` is untouched). Updated expected values: saltCatacombs (stoker edge), bossRally (boss list), corpses (no-corpse list +flue, corpse count 47 to 49), encounters d7 floor 17.5 to 17 (the synthetic dungeon-level pool, mean 17.4; the real Old Delve denies the new defs). No STATE_VERSION bump (58).
- 2026-12-17: Review fixes: the Codex trait text for monsters lives in src/ui/codex/renderers/status.tsx (not bundleText.ts, reverted), so Orsolt now reads 'while a Cinder-flue of its group lives' (Codex render test added); Stoked's log lines stay quiet while the holder is out of the party's sight (statusApplied and statusExpired carry visible:false for a helpful status on a non-party creature out of sight, quietWhen in the log text; discoveries are left as they were, since a muted refresh would otherwise never mark the status seen); groupMateAlive now also requires the same faction and iterates the holder's floor. check green (soak and headless pass alone after a load timeout); T0 20/20 identical.
- 2026-12-17: Done, pending merge. Commits: 53e14dd (build), 6183e4b (review fixes), merged with origin/m55-wave-10 (ETH-210 #292, no conflicts). All five acceptance criteria met, none partial. Verified: npm run check green (301 files; soak and headless pass alone after a load timeout); T0 on the Old Delve vs m55-wave-10, 20 seeds: all hashes identical, no spawn change; boss placement 40 seeds, no shortfall (`miniBoss.ts` untouched). Underfold smoke (20 seeds, party 2) vs m55-wave-10: victories 20 to 19, wipes 0 to 1 (seed 12, floor 17, not a Kilns floor, untraced), turn caps 0 to 0, stuck events 135 to 111; spawns stoker 506, flue 136, Orsolt 20 (one per seed). Orsolt caused 4 of 9 deaths: ETH-166 to tune. Final size M. Peer-review priority High (shared Bundle trigger engine, `applyStatus` signature, Old Delve deny line). `docs/design/m55-deep.html` holds the final Orsolt and Stoked text; the claude.ai artifact still needs a republish. ETH-331 (Wave 12) may fold Stoked into a shared speed effect.
- 2026-12-29: Reconciled in `ETH-346`: merged into `m55-wave-10` in [#293](https://github.com/nk3668/ethuathia/pull/293) (`fa33a14`) and into `main` in Wave 10 [#294](https://github.com/nk3668/ethuathia/pull/294) (`33b45a4`). Outside review waived on Nate's Wave 10 standing go-ahead (2026-12-17; High priority, raised from Medium). **Still owed by original publisher (Nate):** republish the claude.ai artifact for `docs/design/m55-deep.html` so it matches the final Orsolt/Stoked text committed in the repo.
