---
id: ETH-294
title: Add dungeon-exclusive unique gear, gated by drop depth
type: content
status: done
priority: P2
milestone: M5.5
epic: combat-items
size: M
depends_on: [ETH-230, ETH-253]
created: 2026-12-14
updated: 2026-12-17
---

## Summary
Give each dungeon its own small set of unique weapons and equipment that never drop in the other dungeon. In the Underfold, the deeper pools are also gated by the depth of the floor where the drop happens.

## Why
Nate (2026-12-14): unique weapons and equipment should exist that don't show up in every dungeon. Which dungeon you pick should change what you can find, and deeper expeditions should hold discoveries that shallow trips can't.

## Acceptance criteria
- [x] Choose a small exclusive set per dungeon (uniques, built on the M5 artifact system where possible). Document each dungeon's pool, and which Underfold floor depths unlock each deeper pool.
- [x] Use the floor where the drop occurs, including on ascent. A high-Danger surge on a shallow floor cannot bypass a depth requirement. Neither dungeon ever rolls the other's exclusives, and a future third dungeon gets its own pool.
- [x] Test fixed seeds immediately below and at each threshold, including elite and mini-boss drops (and the Treasure Vault, ETH-304, in M5.6). Verify reachability and preserve identification secrecy.
- [x] Show discovered sources in the Codex without revealing hidden depth. Include the new gear in ETH-166.

## Notes
Coordinate with the M5.5 capstone (ETH-166). Details remain open for spec review.

Gear doesn't carry over between runs (`CLAUDE.md` §3), so for now an exclusive's value is in-run power, sale value and the Codex. Design them with heirlooms (M7) in mind: an exclusive is a natural heirloom, and that's when they'll matter most.

## Spec
(2026-12-17, Wave 9. Phase 1 spec, built in phase 2 after Nate approved the names and chances. Nate answered the four questions on 2026-12-17 (see Decisions); the names of the added items still need his approval.)

### What the player sees
- Each dungeon has a small pool of exclusive named gear. An Old Delve exclusive never drops in the Underfold and the reverse. A future third dungeon gets its own pool by setting its dungeon id on new defs.
- Exclusives are artifacts (ETH-045): ordinary-looking, unidentified gear until identified, then named with a fixed bundle. They come from stratum mini-bosses and, at a lower chance, elites, at most one copy of each per run.
- In the Underfold the pool is split into three tiers by the **floor number where the drop happens**. A tier unlocks at its `minDepth`. Floor numbers are already shown to the player, so a threshold reveals nothing about the hidden total depth (21 to 25).
- Gear still does not carry over (CLAUDE.md §3): the value is in-run power, sale value and the Codex. They are natural heirloom candidates for M7.

### Proposed pools (names and numbers are first guesses for ETH-166)
Bases are existing loot-table gear, so an unidentified exclusive looks like any other item of its kind. Effects use existing bundle and trigger kinds only (no new `Effect` kind).

**The Old Delve (4; every `maxDepth` is at most 9, the shallowest roll of that dungeon):**

| Name | Base | Floors | Flavor |
|---|---|---|---|
| Shiftbell | flanged mace | 4 to 8 | The foreman's mace, rung against the rail to end a shift. Whatever it strikes feels the day was long. (on-hit slow or stagger, small damage) |
| Tallowjack | quilted jerkin | 3 to 7 | A miner's coat soaked in lamp tallow until it turns heat and blows. (armor, burn resistance) |
| Pickwright's Eye | owl-eye ring | 6 to 9 | Ground from the lens of the last surveyor's lamp. It finds the seam in anything. (accuracy, small damage bonus) |
| Haulers' Grips | grip gloves | 5 to 9 | Gloves worn through at the palm by a thousand ore-cart ropes. They have never once let go. (damage, status resist to disarm and stun if one exists, else armor) |

**The Underfold (9, three per tier; `minDepth` is the gate, `maxDepth` bounds the single drop floor):**

| Tier | Name | Base | Gate | Flavor |
|---|---|---|---|---|
| I (kilns, and the stone below the Old Delve's reach) | Flueglass | garnet signet | floor 7+ (max 12) | A bead of kiln glass that never cooled. (fire resist, burn on strike) |
| I | Clinkerplate | riveted mail | floor 7+ (max 12) | Armor beaten from slag by a smith who wanted something to hold. (armor, hp) |
| I | Bellows-Lid | round shield | floor 7+ (max 12) | The iron lid of a kiln bellows, still warm on the inside. Blows that land on it come back hotter. (armor, burn on being struck) |
| II (catacombs and grove) | Saltcut | arming sword | floor 13+ (max 18) | Kept dry in a niche for a thousand years; it has never needed sharpening. (damage, bleed or armor-pierce effect) |
| II | Rootbound Cuirass | forged breastplate | floor 13+ (max 18) | Wood that grew into the plate and stayed. It mends slowly. (armor, regen trigger) |
| II | Sapdrawn | recurve shortbow | floor 13+ (max 18) | Strung with something that was not made to be a string. Arrows loosed from it carry the taste of the grove. (damage, accuracy, on-hit poison or slow) |
| III (fathoms and court) | Tidewright's Crown | iron cap | floor 19+ (max 21) | A lead-weighted circlet. Whoever wore it drowned on purpose. (status resist, mp) |
| III | Oathless | longsword | floor 19+ (max 21) | The Court's blade, from a knight who broke the vow it was made for. (damage, accuracy, on-hit heal) |
| III | Hushcord | knotwork pendant | floor 19+ (max 21) | A cord knotted by the Court's sealers, one knot for every word they were forbidden. Its wearer is hard to find in the dark. (evasion, status resist, small hp) |

All `maxDepth` values are at or below 21 (the Underfold's minimum bottom), so the single drop floor exists in every roll. Strata overlap in possible floors (see the strata table in `docs/design/m55-deep.html`), so thresholds are absolute floor numbers, not strata.

### Mechanics and where the gate lives
- **Content:** `ArtifactDef` gets an optional `dungeon` (a `dungeon.*` id, checked through `refs`). An exclusive has `weight: 0`, so the cache roll (`runArtifact`) and the generic drop roll (`rollArtifact`), which both filter `weight > 0`, never see it. The six existing artifacts stay shared (no `dungeon`); see Question 4.
- **New roll (`src/sim/items/exclusive.ts`):** `rollExclusive(site, depth)` for the site's dungeon. Whether an exclusive exists in a run, and which eligible mini-boss carries it, are pure functions of the run seed (own stream `items/exclusive/<id>`, like `artifactDropDepth`), so at most one copy exists per run in any floor build order. Each def's single **drop floor** is a pure seeded pick inside `minDepth` to `maxDepth`: with probability 0.5 one of the dungeon's mini-boss floors in that window (pure from the rolled strata) when there is one, else any floor in the window. On that floor, and only that floor, the mini-boss and the elites roll for it at the chances below. The item is attached by `withEliteLoot`; the `claimed` list already used for artifacts stops a second monster on the floor from carrying the same def. The drop floor is also the unit the Treasure Vault (ETH-304) will share.
- **The gate:** `rollExclusive` compares `def.minDepth` with `site.depth`, the **floor's own depth** (`floorNode(...).depth` in `ELITE_LOOT_HOOK`, `ctx.depth` in `miniBoss.ts`, `floor.depth` in `encounterSurge.ts`). It must never use `at = depth + row.extraDepth` (that is only for the item table) and never Danger. A high-Danger surge on a shallow floor changes the monsters, not `site.depth`, so it cannot pass the gate. A test asserts it.
- **Dungeon id:** `EliteLootSite` gets `dungeon: string`, filled from `runDungeon(state).id` at the call sites. Respawn and surge sites keep `artifacts: false`, so they roll no exclusive. Drops on the way back up are therefore only what monsters were given when the floor was built, gated by that floor's depth in either direction.
- **Main RNG unchanged:** the exclusive decision uses its own derived stream and runs after the existing artifact draws are consumed, so existing draws shift only in runs where an exclusive actually drops.
- **Cross-dungeon:** `rollExclusive` filters `def.dungeon === site.dungeon`. A content check (`ARTIFACT_KIND.check`) fails at load if an exclusive has `weight > 0`, an unknown dungeon, or a `maxDepth` above that dungeon's `depth.min`.
- **Third dungeon:** new defs with `dungeon: 'dungeon.x'`; no code change.

### Elites, mini-bosses, Treasure Vault
- **Carriers (Nate, 2026-12-17): mini-bosses and elites, elites lower.** Proposed per-def chances, each rolled once per monster on the def's drop floor, from the exclusive stream (named constants, tuned in ETH-166):
  - mini-boss (loot tier 3): **0.5**;
  - elite loot tier 2: **0.12**; elite loot tier 1: **0.06** (the scaling is roughly a quarter and an eighth of a boss); tier 0 monsters never.
  - Because most drop floors are not boss floors (see Mechanics: 0.5 are chosen as boss floors), a def shows up in roughly a quarter to a third of runs that reach its tier. With 3 defs per tier that is about one tier item every two to three runs that reach the tier, a first guess for ETH-166.
  - A drop is still the monster's gear slot: it replaces the gear that monster would have carried (the normal roll is still made and discarded, so the main stream is unchanged).
- **Once-per-run claim:** the pure drop floor plus the `claimed` list on that floor give at most one copy per run in any build order. The Treasure Vault (ETH-304) can offer an exclusive only on a floor that is that def's drop floor, with the same `claimed` check, so a vault and a boss can never both give it. If ETH-304 wants vaults to roll on other floors, that is an ETH-304 spec decision that needs the claim stored in run state (not needed here).
- **Rare unique and surge/respawn** monsters never roll exclusives (`artifacts: false`).
- **Rare unique (Ethan)** keeps its own `weight: 0` artifact and is not an exclusive.
- **Treasure Vault (ETH-304, M5.6):** calls the same `rollExclusive(site, depth)` with the vault floor's depth and the run's dungeon, so it is gated and dungeon-bound for free. It must share the once-per-run claim, so a boss and a vault never give the same item. Note this in ETH-304's Log when ETH-294 merges.

### Codex, tooltip, log
- Codex artifact entry gets a "Found in" row once discovered: "The Underfold, from a stratum mini-boss at floor 13 or deeper". It shows "floors 7 to 12" when the window ends above the dungeon's shallowest possible bottom floor, else "floor 13 or deeper", so it never reveals the total depth. Shared artifacts keep their current "Found" row. Undiscovered entries show only the def's `hint`, which names no floor and no dungeon depth.
- Identified item tooltip: the usual bundle text plus "Exclusive to <dungeon>." Unidentified items are unchanged.
- Log: no new line. The existing identify line names the artifact, and the mini-boss death drop line is unchanged (it never names the item before identification).

### Identification secrecy (ETH-142)
Items are built by `makeArtifact`: `identified: false`, ordinary base item, fixed enchant stored on the instance like any other. No event, log or chronicle payload carries the artifact id before identification (the existing §11.6 sweeps extend to the new defs). The dungeon and floor gate appear only in the Codex entry, which is discovered by identification.

### Save impact
None expected: `ItemInstance.artifact` already exists, `ArtifactDef.dungeon` is content, and no `RunState` field is added. **No STATE_VERSION bump.** (Will ask before any.) An old save with an unknown artifact id is already handled by `artifactProblems`.

### Expected effect on T0 (`npm run sim -- --seeds 20 --compare origin/main`)
- The Old Delve is not bit-identical with exclusives on: in runs where a mini-boss carries one, the floor's items, Codex discoveries, state hash, items carried out and Trophies from sold items change, and possibly fight outcomes. Expect diffs only on seeds whose exclusive roll hits (a minority).
- With a tunable `EXCLUSIVE_RUN_CHANCE = 0` (the policy's "new content off"), expect **0 hash diffs**, because loot stream keys and the `weight > 0` pools are unchanged. Run both and record both with the commit hash.
- The Underfold has no T0 baseline; run a 20-seed smoke run with `--dungeon underfold` for stalls and crashes (after ETH-329's step budget fix, or its caps read false).
- Metrics that move with it on: items carried out and Trophies per run, win rate slightly if an exclusive is equipped. T1 to T3 wait for ETH-166.

### Tests
- Registry: every exclusive has `weight 0`, a known dungeon, `maxDepth <= that dungeon's depth.min`, a gear base, and never appears in `runArtifact` or `rollArtifact`.
- Cross-dungeon: many fixed seeds in each dungeon; no Old Delve run carries an Underfold exclusive and the reverse.
- Thresholds: fixed seeds that place each exclusive on a boss at floors 6/7, 12/13 and 18/19 (one below and at the threshold): carried at the threshold, absent below it. The same pairs again with the carrier an elite (loot tier 1 and 2).
- Elite versus boss chance: over many fixed seeds on a forced drop floor, the carry rate is 0.5 for a mini-boss, 0.12 for a tier 2 elite and 0.06 for a tier 1 elite (within a tolerance), elites always below the boss; tier 0 monsters never carry.
- Shared claim: with a boss and elites on the drop floor, no run carries two copies of one def.
- Surge: raise a below-threshold floor's Danger (surge and out-of-depth) and assert no exclusive; also a floor one below the threshold with `extraDepth: 1` must not pass.
- Return trip: descend and ascend; surge and respawn waves roll no exclusive and what a boss carried is unchanged.
- Once per run: build floors forward, reversed and shuffled; the carried set is the same.
- Secrecy: carried and dropped exclusives are `identified === false`; snapshot, name, `stateNote`, drop and pickup events equal a plain item of the same base; no real-name substring in the log or chronicle (extend the ETH-052 elite loot guard).
- Codex: the dungeon and floor row shows only when discovered; `probesByKind.artifact` still yields a discovery for each new def; no total-depth string anywhere.
- Reachability: `tools/content-reachability.ts` reports each exclusive reachable.

### Affected files (for the build)
`src/content/artifacts.ts` (field, schema, check) and a new `src/content/exclusiveArtifacts.ts` (the thirteen defs, keeping the file small), `src/sim/items/exclusive.ts` (new), `src/sim/combat/eliteLoot.ts` (site dungeon, call), `miniBoss.ts` (pass the dungeon id, boss floors and sibling floors; `encounterSurge.ts` and `monsters.ts` needed no change), `src/ui/codex/renderers/artifact.tsx`, tests above, `docs/design/m55-deep.html` (record the approved pools), `docs/ARCHITECTURE.md` §11.6 (extend the elite loot guard row), and the ETH-166 and ETH-304 Logs.

## Decisions (Nate, 2026-12-17)
1. Pool size: Old Delve 4, Underfold 9 (three per tier).
2. Thresholds: floors 7, 13 and 19.
3. Carriers: mini-bosses and elites, elites at a lower chance (proposed 0.5 / 0.12 / 0.06 above, to approve).
4. The six existing artifacts stay shared.
Approved the same day: all 13 items (names, slots, flavor, closed floor windows) and the carry chances 50% mini-boss, 12% tier 2 elite, 6% tier 1 elite, as named constants (`EXCLUSIVE_CARRY_CHANCES`) for ETH-166.

## Questions (as first asked; answered above)

1. **Pool size.** (a) Old Delve 3, Underfold 6 (two per tier). (b) Old Delve 2, Underfold 4. (c) Old Delve 4, Underfold 9 (three per tier). **Recommend (a):** with one copy per run and about a 0.3 chance per mini-boss, six Underfold items across three tiers still give a repeat player something new for several runs without thinning each tier. Names and flavor above are open to change.
2. **Underfold depth thresholds.** (a) Floors 7, 13, 19. (b) Floors 4, 10, 16 (each tier opens one stratum sooner). (c) Two tiers only: floors 10 and 16. **Recommend (a):** the Old Delve's own exclusives end at floor 9, so Underfold tier I starts where that pool ends, and tier III is out of reach of any shallow surge or a party that has not outgrown the Old Delve. Floor 19 can be the Fathoms or the Court depending on the run.
3. **Where exclusives drop.** (a) Stratum mini-bosses only (a guaranteed carrier per tier; one copy per run via the seeded roll). (b) Mini-bosses plus tier-2 elites on the item's single drop floor (the existing artifact model). (c) Mini-bosses plus the Treasure Vault later (ETH-304), no elites. **Recommend (a), with (c) following automatically when ETH-304 is built:** elites roll an artifact only 0 to 5% of the time, so (b) would leave the deeper tiers rarely reachable.
4. **The six existing artifacts (Emberbrand, Wardwall, Quietstep, The Long Patience, Hollowgrace, Carrion Crown).** (a) Stay shared: either dungeon can hold them, as today. (b) Become Old Delve exclusives (the Underfold would lose its shallow cache artifacts). (c) Split: some shared, some moved. **Recommend (a):** it leaves the Old Delve's cache and drop behavior unchanged (the T0 check above), and the new exclusives add what Nate asked for without taking anything away.

### Optional thematic ideas (not in scope)
- A one-line provenance on each exclusive's identified tooltip naming the stratum it came from (a Codex and heirloom hook for M7).
- A small bonus if one run finds two exclusives of the same dungeon (a ETH-166 tuning idea).
- A "last bearer" epitaph line when an exclusive's carrier dies, for M7's graves.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: broadened to per-dungeon exclusive uniques (Nate wants gear that doesn't appear in every dungeon). Stays in M5.5; dependencies reviewed, unchanged.
- 2026-12-15: Replanned to M5.5 Wave 7 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 9, was Wave 7 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 9 (branch `eth-294-exclusive-gear` from `m55-wave-9`), idea to in-progress; the spec settles the open details. Nate: the content choices (names, pool sizes, depth thresholds) go to him as spec questions, and the approved pools are recorded on `docs/design/m55-deep.html`.
- 2026-12-17: Spec written (phase 1, no code): exclusive pools per dungeon on the artifact system, mini-boss carriers, gate on the floor's own depth, 4 open questions for Nate (pool size, thresholds, carriers, existing artifacts).
- 2026-12-17: Nate answered the spec questions: 4 + 9 pool (Old Delve 4, Underfold 9), thresholds floors 7/13/19, mini-bosses and elites carry (elites lower), six existing artifacts stay shared. Spec updated: 13 items, carrier chances 0.5 boss / 0.12 elite tier 2 / 0.06 elite tier 1 (proposed), shared once-per-run drop floor, elite and chance tests. Awaiting name approval before Phase 2.
- 2026-12-17: Nate approved the 13 items (as listed) and the carry chances 50% / 12% / 6% (named constants for ETH-166). Phase 2 built locally on `eth-294-exclusive-gear` (no push, no PR yet): 13 defs in `src/content/exclusiveArtifacts.ts`, `ArtifactDef.dungeon`, `src/sim/items/exclusive.ts` (seeded drop floor, `rollExclusive`), `eliteLoot.ts`, `miniBoss.ts` (site dungeon, boss floors, key), Codex Found row and the identified-item note, `docs/design/m55-deep.html` section, ARCHITECTURE 11.6 rows, `test/sim/exclusiveArtifacts.test.ts` (25 tests). Differences from the spec: (1) the exclusive stream is `items/exclusive/<def>/<monster key>` (one per monster) plus `items/exclusive/<def>` for the drop floor; (2) a hit replaces the monster's gear, or is added when the monster's own carry roll missed; (3) `tools/content-reachability.ts` now skips an artifact's base item only when the item has no loot entry (an exclusive's base is also a plain loot item); (4) `test/sim/ethan.test.ts` and the elites artifact-uniqueness test now count shared artifacts only (exclusives have their own scale and test); (5) no new log line (the identify line already names the artifact); the item note says "Exclusive to <dungeon>" once identified. T0 off (chances 0) vs 8be65b2, 20 seeds: all 20 hashes identical. T0 on: 17 of 20 hashes move (seeds 2, 4, 6 to 20), each a carrier hit (seed 1 also has a carrier, on a floor it never reached; seeds 3 and 5 have none). Open for ETH-166: with these chances almost every run holds an exclusive (19 of 20 Old Delve seeds; the Underfold holds about 5 of 9 per full dungeon, mostly tier III elites), more than the quarter to a third per item the spec guessed.
- 2026-12-17: Nate: keep the carry frequency as built (50% / 12% / 6%); ETH-166 judges it with the rest of the balance.
- 2026-12-17: Nate accepts the 17 Old Delve T0 hash moves (every one a carrier hit) as the new baseline.
- 2026-12-17: Note for ETH-166: exclusives are common at these chances (19 of 20 Old Delve seeds; about 5.25 of 9 per Underfold run, mostly tier II and III from elites, since every elite on an item's drop floor rolls on its own). If the capstone finds them too common, three options: (a) lower the elite chances (e.g. 0.02 / 0.04); (b) scale the chance by how many eligible monsters stand on the drop floor; (c) add a per-def run-presence roll (a seeded chance that the item exists in a run at all). The constants are `EXCLUSIVE_CARRY_CHANCES` and `EXCLUSIVE_BOSS_FLOOR_SHARE` in `src/content/exclusiveArtifacts.ts`.
- 2026-12-17: Review fixes (fresh review, no blockers): (1) `rollExclusive` takes `floorId` and `siblings` and, with a route fork, lets one sibling floor at the drop depth, picked from the seed (`items/exclusive/<def>/floor`, like caches), carry a def; (2) a content check rejects a `rare.drop` naming an exclusive artifact; (3) the Codex row shows "floors 7 to 12" when the window ends above the dungeon's shallowest bottom floor, else "floor N or deeper" (so the Old Delve's and Underfold tier III's ends at their dungeon's minimum stay hidden); (4) a real-run test builds only the drop floor at 13+ and 19+; (5) the "inverted" maxDepth message was reworded and a below-gate test added.
- 2026-12-17: Note for ETH-166: when two defs share a drop floor, the first registered wins on a double hit (one gear slot per monster, and a monster's own carry replaced), and a shared artifact that the exclusive displaces is lost for that run.
- 2026-12-17: Orchestrator verification on d83b9a6: `npm run check` green apart from the soak load timeout (passes alone, 4/4); T0 on the Old Delve, 20 seeds vs 8be65b2, moves 17 of 20 hashes (seeds 2, 4, 6-20), the same carrier-hit moves Nate accepted (win 90% to 95%). Fresh-context Claude review: nothing important; all five minors and the nits fixed in d83b9a6. Done. PR into `m55-wave-9`; peer-review priority High (loot RNG streams, hidden state in the Codex, expected values of existing tests), outside review waived by Nate's Wave 9 standing go-ahead.
