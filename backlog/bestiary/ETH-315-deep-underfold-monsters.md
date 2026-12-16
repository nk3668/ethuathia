---
id: ETH-315
title: Monsters for the deep Underfold (Danger 15 to 25)
type: content
status: done
priority: P2
milestone: M5.5
epic: bestiary
size: M
depends_on: [ETH-230]
created: 2026-12-14
updated: 2026-12-15
---

## Summary
The bestiary thins out above Danger 16 and has only one monster (`cavern_brute`, band 7 to 99) above Danger 18, yet the Underfold reaches Danger 21 to 25. Give the deep Danger band (15 to 25) monsters of its own.

## Why
Found while specifying ETH-230: deep placeholder floors would draw from a pool of one or two monsters (corrected on 2026-12-14: the first spec note said "nothing above Danger 14"). ETH-230 caps the Danger monsters are drawn at (`StratumDef.dangerCap`) as a stopgap. Design: `docs/design/m55-deep.html`.

## Acceptance criteria
- [x] Regular monsters cover every Danger from 15 to 25, so no floor has an empty pool.
- [x] The `dangerCap` stopgap (strata 5 to 7) is removed by this item or by the strata items (ETH-251, ETH-252, ETH-253).
- [x] T0: the Old Delve is unchanged.

## Notes
- The scope is open and gets decided at spec time: either pull the deep strata's regular monsters (ETH-140, ETH-251, ETH-252, ETH-253) forward so they are built early, or add shared deep "wanderer" monsters that edge-spawn across strata 5 to 7.
- ETH-230's `dangerCap` is a stopgap that this item or the strata items remove.
- Wave 4, beside ETH-251: the spec must not pull the Grove's monsters forward (shared deep wanderers, or ETH-252/253 monsters only).

## Spec
Status: drafted 2026-12-15 (ETH-315 Phase 1), waiting for Nate. Peer-review priority: **Medium** (content-only, no engine or save change, no new mechanic; the risks are new RNG-visible pool entries in the Underfold, the dangerCap removal that changes strata 6 and 7 at once, and shared hot-spot edits; the Old Delve T0 must stay identical).

**Chosen approach: shared deep "wanderers" (a new family, Deepkin), not ETH-252/253 monsters built early.** Reasons: (1) ETH-252 and ETH-253 own their families (Fathomkin, Tidewrights, Sworn, Umbral), mini-boss guards, edge spawns and Greek-glyph reservations, and ETH-253 needs ETH-250 and ETH-252 first; building their regulars early would split those items and leave them half-specced. (2) The wanderers are generic enough to sit in any deep ecology, so the cap can come off strata 6 and 7 now, without waiting for Waves 5 and 6. (3) They take none of the Grove's names or glyphs (Y R j and the mu), nor any ETH-254 reservation.

### 1. Today's pool and the target
Non-hand-placed monsters that can be drawn at Danger 15 to 25 today (`monsterWeightAt`, band `[min, max]`):

| Danger | Monsters (before ecology) | Count |
|---|---|---|
| 15 | sablewing swarm, cairn axeman, basalt giant, grave cantor, weeping shade, vigil lector, cured husk, brineveil, grave sexton, thurifer, shroudweaver, deepmaw, cavern brute | 13 |
| 16 | the same without sablewing swarm and cairn axeman | 11 |
| 17 | brineveil, grave sexton, thurifer, shroudweaver, deepmaw, cavern brute | 6 |
| 18 | thurifer, shroudweaver, deepmaw, cavern brute | 4 |
| 19 to 21 | deepmaw, cavern brute | 2 |
| 22 to 25 | cavern brute (band 7 to 99) | 1 |

After the strata's ecologies (closed `allowTags`): stratum 6 (bogkin, restless_dead, tunnel_beasts, floodborn, Danger 16 to 21) has at Danger 19 to 21 only the Deepmaw; stratum 7 (delvers, restless_dead, constructs, giants, Danger 19 to 25) has only the cavern brute (giants) at 19 to 25. Stratum 5 (fungi, giants, tunnel_beasts, mossfolk, Danger 13 to 17) is thin at 16 to 17. Today `dangerCap: 12` (strata 5 to 7) hides all of this by drawing as if the floor were Danger 12 (`monsterWeightAt` clamps the Danger; the cap is merged into the floor ecology in `src/sim/floors/dungeon.ts`). The Deepmaw (min 12) is the one deep monster under the cap, so it dominates the capped Fathoms.

Target: every Danger 15 to 25 has at least 3 distinct drawable regular monsters in the pool of every Underfold stratum that covers it (stratum 5 left to ETH-251, see 3), and at least 4 from Danger 16 up in strata 6 and 7 once the cap is off.

### 2. The new monsters: family Deepkin (`family.deepkin`, key `deepkin`)
Family text: "Things that came up from below the last stratum and go where they like. They belong to no hall." The six are regular (not handPlaced), none a unique, none from the Grove, and all stat sketches follow DIFFICULTY_PHILOSOPHY 8.1 and 8.2 (from Danger 12: +8 to 10 HP and +1 to 2 damage per +3 Danger; the page's deep strata table is the reference). Danger is min / peak / max; glyphs are Greek and must be confirmed against the bundled font's cmap and the glyph-uniqueness test in `test/ui/rankMarks.test.ts` (ETH-254) when built; none is on ETH-254's reserved list (Sigma, xi, Psi, Omega, Phi, Pi, Delta, Lambda, mu) or the Grove's, and none is lowercase z.

| Monster | Glyph | Role and tags | Danger | Sketch (HP / dmg / arm / ev / spd) | Power | Weight, threat |
|---|---|---|---|---|---|---|
| Rust-tusk | chi | brute, beast | 15 / 17 / 23 | 40 / 8 / 2 / 0 / 95 | None: hits hard | 4, 15 |
| Vault-shell | beta | brute, beast | 16 / 18 / 25 | 62 / 6 / 6 / 0 / 70 | None: very tanky | 3, 18 |
| Cinder-gnats | kappa | swarm, swarm (sharesTile) | 15 / 17 / 23 | 20 / 4 / 0 / 3 / 115 | Passive: each hit sets the target burning (a bundle trigger, no ability), as the Sablewing swarm poisons | 4, 12 |
| Wickhound | omega | skirmisher, beast | 18 / 20 / 26 | 42 / 9 / 0 / 4 / 125 | None: fast | 3, 18 |
| Unraveller | Xi | caster, small_folk (MP 4) | 19 / 21 / 27 | 36 / 3 / 1 / 2 / 90 | Ability: Unpicking gaze, `hexAbility` applying `status.exposed` for 4 turns to the nearest adventurer within 4, cooldown 5, tags `debuff`, `ranged`, no damage. It picks the seams out of armor, so it answers a tank-heavy party | 3, 15 |
| Plinth-colossus | sigma | brute, giant | 22 / 24 / 29 | 96 / 13 / 4 / 0 / 75 | None: hulking, hits very hard | 2, 30 |

Four of six have no ability and one has only a passive, per Nate's rule (the abilities that exist are thematic, not a generic bolt). All six leave corpses by default for their tags (the Cinder-gnats and Plinth-colossus, a swarm and a giant, follow the default table in `monsters.ts`; check `leavesCorpse` when built). Clean-room names, original descriptions, hints and Codex text (each hint is one sensory line, each description says what it does and why it is dangerous). Codex tiers `{ basics: 1, stats: 3, lore: 10 }` like the Deepmaw.

Resulting counts of drawable regular monsters (Deepkin alone, before the stratum's own families): Danger 15: 2; 16, 17: 3; 18: 4; 19 to 21: 5; 22, 23: 6; 24, 25: 4. With each stratum's own families, strata 6 and 7 have at least 4 at every Danger they cover, and the global pool at Danger 19 to 25 goes from 1 or 2 to at least 5.

### 3. Ecology edits and the dangerCap
- Define `family.deepkin` and the six monsters in a new content file (`src/content/deepkinMonsters.ts`, family in the same file to keep `families.ts` out of the hot-spot list), registered in the content index (one line).
- **Stratum 6 (Black Fathoms) and stratum 7 (Hollow Court):** add `deepkin` to `allowTags` and `tagWeights` (1.0, so the Deepkin do not out-weigh the stratum's own families at 1.5) and **delete `dangerCap`** from both defs. This is a placeholder ecology edit in the same file the strata items replace in place; ETH-252 and ETH-253 must keep `deepkin` as a low-weight edge family (about 0.3) when they replace the ecology, or their own monsters must cover every Danger in their range, which the new coverage test enforces.
- **Deepmaw dominance (note for ETH-166):** with the cap off the Fathoms pool at Danger 16 to 21 is the Deepmaw (weight 3 x 1.5 floodborn tag, peak 17) plus Rust-tusk, Vault-shell, Cinder-gnats, Wickhound and Unraveller, so the Deepmaw stops being the only deep draw. Add a line to ETH-166's Notes that Deepmaw share is worth checking.
- **Stratum 5 (Grove) is ETH-251's.** I do not edit its def. Handoff note for whichever of ETH-251 and ETH-315 merges second: the Grove's `dangerCap` and the `PLACEHOLDER_DANGER_CAP` constant are removed by ETH-251 (it owns stratum 5); the Deepkin may join the Grove as an edge family at weight 0.3 (it needs Danger 15 to 17 coverage only), added by ETH-251 if it merges second (one `allowTags` entry) or by a one-line follow-up in ETH-315 if ETH-315 is second. If ETH-251 merges first and deletes the constant, ETH-315 rebases and drops its constant use (it deletes only the two `dangerCap` lines). Keep the `dangerCap` mechanism in the sim and schema (it stays tested and costs nothing); only the values go.
- Tests that mention the cap: `test/sim/floodborn.test.ts` line 205 comment ("Under the placeholder cap") is reworded; the ETH-314 reachability test (`test/content/reachability.test.ts`, "applies a stratum dangerCap") uses the live Underfold def and will break once the cap is gone, so it is rewritten to use a synthetic capped stratum in a synthetic dungeon.

### 4. Old Delve identity, reachability, guards and tests
- **Old Delve unchanged:** the Deepkin enter no Old Delve ecology (its three strata have closed `allowTags` without `deepkin`), and their Danger bands start at 15 while the Old Delve reaches Danger 12 (plus 2 for out-of-depth or the return surge). T0 `npm run sim -- --seeds 20 --compare a0fc593` expects 0 hash diffs; a content test asserts the Deepkin are in no Old Delve stratum pool at any Danger.
- **ETH-143 reachability:** `reachabilityProblems()` stays empty (the Deepkin reach through strata 6 and 7 on the Underfold's floors 16 to 25).
- **Section 11.6 guards:** no new Effect kind, ItemPropertyKind, secret-bearing event or range config; the passive burn uses the existing `applyStatus` trigger, the ability the existing `hexAbility` (check `EFFECT_POTENCY_CASES` and the ability tag guards still pass); the new Codex entries are covered by the existing monster Codex probes in `test/ui/codex.test.tsx`.
- **`test/content/bestiary.test.ts`:** the upper bound (currently 40, and the title string "18-37") goes up to the new count (46 now; ETH-251 raises it as well, so the second to merge takes the larger value). Role and tag minimums are unaffected. The per-Danger 1..11 loop is unchanged; add a new loop for 15..25 (see below).
- **Corpse count:** the per-monster corpse tests (`test/content/saltCatacombs.test.ts` style) get a matching Deepkin check; no global corpse count is touched.
- **New tests:** `test/content/deepkin.test.ts` (family and monster shape, unique glyphs, stats follow the bands, in no Old Delve pool, per-stratum drawable count of at least 3 at every Danger 15 to 25 for strata 6 and 7 with the real `floorEcology`, no `dangerCap` on strata 6 and 7, Codex hint and description text present); `test/sim/deepkin.test.ts` on a fixed seed with a hand-built map for the two behaviors: the Unraveller exposes the nearest adventurer in range and respects its cooldown and MP, and the Cinder-gnats' hit sets the target burning.
- **Smoke:** `npm run sim -- --seeds 20 --dungeon underfold` with the spawn report (ETH-239) on, to show that the Deepkin appear in strata 6 and 7 only and that no stratum has an empty pool; the result and the commit hash go in the Log. No T1 to T3: balance is ETH-166's.
- **Save and state:** content only, so no `STATE_VERSION` bump (stays 58).
- **Hot spots:** `underfoldStrata.ts` (my edits touch only the stratum 6 and 7 defs; ETH-251 edits stratum 5), `bestiary.test.ts` (one bound line), the content index (one line) and INDEX.md (only this item's row). The second to merge rebases.

## Decisions (Nate, 2026-12-15)
All four recommendations approved: (1) shared Deepkin wanderers; (2) Deepkin at 0.3 in the Grove, added by whichever of ETH-251 and ETH-315 merges second, and this item does not edit the stratum-5 def (ETH-251 removes the Grove's cap and flips its line in test/sim/underfold.test.ts); (3) six monsters as specced; (4) Deepkin stay as a 0.3 edge family in strata 6 and 7 after ETH-252 and ETH-253 (Notes added to both items). Build change: the Vault-shell's speed is 75, not 70, because the bestiary test floors speed at 75.

## Questions
1. **Approach.** Recommend A: shared Deepkin wanderers (above). Alternative B: build ETH-252/253's regular monsters early (Anvil crab, Needlefin school, Harpooner, Trench-gulper, Dread-psalmist, Oathshield, Oathblade, Vow-keeper, Dusk-stalker). B gives a final cast sooner but moves two L items' work into a Wave 4 item and leaves their families and glyph reservations half-built.
2. **Deepkin in the Grove.** Recommend a low-weight (0.3) edge appearance in stratum 5, added by whichever of ETH-251 and ETH-315 merges second, so the cap-free Grove has depth in Danger 15 to 17. Alternative: no Deepkin in the Grove (ETH-251's own monsters cover 13 to 17 by design), which makes the handoff note unnecessary.
3. **How many wanderers.** Recommend six (as above, giving at least 4 drawable at every Danger 16 to 25 in strata 6 and 7). Alternative: four (drop the Cinder-gnats and the Wickhound, giving 3 at most Dangers), which is a smaller review and leaves ETH-252 and ETH-253 to fill the rest.
4. **After ETH-252 and ETH-253.** Recommend the Deepkin stay in strata 6 and 7 as a low-weight (0.3) edge family when those items replace the ecology, protected by the new coverage test. Alternative: those items remove the Deepkin once their own monsters cover every Danger, and ETH-315's ecology edit is then temporary.

## Log
- 2026-12-14: Created from Nate's answer to ETH-230 question 1.
- 2026-12-15: Replanned to M5.5 Wave 4 (waves now hold two items that build in parallel; Nate).
- 2026-12-15: Spec and questions written (Phase 1, Claude Opus; no code yet). Status in-progress.
- 2026-12-15: Nate approved all four spec recommendations; building (Phase 2). Handoff for the second to merge: ETH-251 removes the Grove's dangerCap and PLACEHOLDER_DANGER_CAP; bestiary bound is 46 here (ETH-251: 44), so 50 combined; buriedVigil.test.ts excludes family.deepkin and ETH-251 must add its own families; the Grove may add deepkin at 0.3.
- 2026-12-15: Built (Phase 2, commit de7bd19). Six Deepkin (rust_tusk, vault_shell, cinder_gnats, lamp_eater, unraveller, plinth_colossus) in strata 6 and 7; dangerCap off both; Greek letters chi beta kappa omega Xi sigma added to GREEK_PROBE and checked against both bundled font weights; bestiary bound 46; corpse list updated; ETH-166 Deepmaw-share criterion and ETH-252/253 Notes added. npm run check: typecheck and lint clean, all tests pass (soak, headless, runSummary, workerHost pass alone; they time out under load). T0 on the Old Delve, 20 seeds vs a0fc593: all 20 state hashes identical. Underfold smoke, 20 seeds vs a0fc593: 16 victories, 3 wipes (baseline 17 and 2; deaths: grave_sexton 2, deepmaw 1, none by a Deepkin), 1 turn-cap run (baseline also 1, seed 6), stuck events 372 -> 257, depth mean 21.25 vs 21.30; all six Deepkin spawn (spawn report) and only in black_fathoms and hollow_court. Status pending-review. Peer-review priority Medium.
- 2026-12-15: Review fixes (fresh reviewer): Lamp-eater renamed Wickhound (monster.wickhound; the gallery already has a Lamp-eater moth); Cinder-gnats got codexTiers; Codex text reworded (family, Vault-shell, Unraveller and its own hint); glyphs recorded in VISUAL-DESIGN 4.6 and the m55 page (plus Deepkin edge-family mention in strata 6 and 7); unconditional cooldown check, a range-4 gaze test and a burn-refresh test; Notes added to ETH-252 and ETH-253. check green (load-sensitive files rerun alone), T0 20/20 identical. The m55-deep artifact on claude.ai still needs republishing from docs/design/m55-deep.html.
- 2026-12-15: Merged origin/m55-wave-4 (9751d5f, ETH-251 merged first) into the branch. Resolved: both content exports; bestiary bound 50 (speed floor 70 from ETH-251); buriedVigil exclusions (deepkin and rootkin); corpse list combined; Grove (STRATUM_PETRIFIED_GROVE) now allows deepkin at 0.3 (Nate); PLACEHOLDER_DANGER_CAP removed (nothing uses it); Vault-shell speed 70 as specced; underfold, petrifiedGrove and deepkin tests updated (Grove uncapped, Deepkin in strata 5 to 7 only). docs/design/m55-deep.html changed (Deepkin edge notes in strata 5 to 7, the six glyphs): the artifact needs republishing from it at wave close. Item done.
- 2026-12-15: Underfold smoke after the merge (20 seeds vs 9751d5f): 11 victories vs 14, 6 wipes vs 5 (none by a Deepkin), turn-cap runs 3 vs 1. Diagnosed: the two new caps (seeds 3 and 10) are an existing AI chase loop against elite swarms with Swift and Hexspitting. On seed 10 the swarm is the Cinder-gnats; on seed 3 it is ETH-251's Pollen-mites, and that seed still caps with every Deepkin removed. It is not Deepkin content, so it was filed as ETH-320 rather than blocking this item. Fresh-context Claude review done; Nate gave the go-ahead to merge (2026-12-15).
