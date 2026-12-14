---
id: ETH-230
title: The second dungeon skeleton - The Underfold on placeholder strata, unlock, picker, per-stratum encounters and area-scaled turn cap
type: feature
status: in-progress
priority: P1
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-229]
created: 2026-12-08
updated: 2026-12-14
---

## Summary
The first half of the second dungeon, **The Underfold** (21 to 25 floors, hidden): a `DungeonDef` with seven placeholder strata on `floor.halls` using existing monsters, unlocked by the first Old Delve victory, offered in a dungeon picker, with a per-stratum `encounters` override, an area-scaled floor turn cap, a `--dungeon` option for `npm run sim`, and a first long-run report. The real themes, floor types and monsters arrive in later items; the long-run close-out is ETH-248.

## Why
Nate (2026-12-08): two dungeons, the first easier (about 10 floors) and the second about 20 to 25 floors and much harder. Building the skeleton first (design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10)) shows cap and surge problems seven waves before the capstone and gives every theme item a place to plug in (`CLAUDE.md` section 1, "Risk is a choice").

## Acceptance criteria
- [ ] A clean-room `DungeonDef` `dungeon.underfold` (name, description, hint, Codex) with seven placeholder strata on `floor.halls`, ecologies built from existing monster families, lengths 3 to 4 summing to 21 to 25, Danger start 1 and +1 per floor. Stratum ids and theme names match the page so the theme items replace them in place.
- [ ] Unlocked by the first Old Delve victory (a milestone); the Cartographer takes the unlock over later (ETH-174). The Prepare screen's dungeon picker lists it once unlocked, with its depth range and a Danger note.
- [ ] `StratumDef.encounters`: an optional partial encounter profile merged over the dungeon's and read where the encounter code reads the dungeon's profile today.
- [ ] Area-scaled floor turn cap (1,000 x floor area / 2,048, rounded to 100); `floorCapPercent` still applies on top. The Old Delve's cap is unchanged.
- [ ] `npm run sim -- --dungeon <id>` runs a chosen dungeon.
- [ ] A first long-run report (party 1 and 4) recorded in the Log: turns per floor and per run, caps hit, return-trip wipe share, level by floor, currency per hour, harness speed.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- The ETH-231 and ETH-232 dependencies were removed (2026-12-10): the skeleton uses halls and existing monsters, so it can go first.
- Anything that changes difficulty is for ETH-166; this item only reports and raises caps where a run cannot finish.
- Whether the time-away simulation (ETH-128) needs a per-run time budget for long runs: only record how long a headless run takes.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5 split agreed).
- 2026-12-09: No longer depends on ETH-166: Nate moved that capstone to the end of M5.* (merged with ETH-233), so this dungeon is built on the untuned Old Delve and both are balanced together in ETH-166.
- 2026-12-10: Re-scoped to the skeleton ("230a" on the design page) by the M5.5 split with Nate. The long-run close-out moved to ETH-248, the deep bestiary to the per-stratum items; dependencies reduced to ETH-229.
- 2026-12-14: Claude lane claimed ETH-230 for M5.5 Wave 1 (paired with Codex's ETH-232, then ETH-254) on eth-230-underfold-skeleton in .claude/worktrees/eth-230, targeting m55-wave-1. Codex reviews the PR. Spec drafted for Nate's approval.

## Spec

### Player-visible behavior
- After the first victory (any dungeon; until the Underfold exists that is always the Old Delve), the milestone opens `dungeon.underfold`. The run summary lists it under unlocks like other milestone unlocks. A profile that already has a victory gets it at the end of its next run (unlocks are checked in `applyRunResult`).
- The Prepare screen's Dungeon panel (`DungeonPanel.tsx`) lists "The Underfold" once open, beside the Old Delve, with a public depth range ("about 21 to 25 floors") and a Danger note ("starts like the Old Delve, ends far deeper"). The rolled depth and strata stay hidden. ETH-295 later adds the relative difficulty label, so the row is built to take extra text.
- A run in the Underfold plays like an Old Delve run, but with seven stratum bands (announced as each is reached, as today), 21 to 25 floors, Danger 1 up to 21 to 25, and a per-floor turn cap that grows with floor area. The relic is on the bottom floor; victory is still "relic, then walk out".
- Codex: a dungeon entry (name, description, hint) and seven stratum entries (placeholder text, replaced in place by ETH-138/137/139/140/251/252/253).
- `npm run sim -- --dungeon dungeon.underfold` runs that dungeon (Question 4 for its default cap).

### Scope
1. `dungeon.underfold` in `src/content/dungeons.ts`: depth 21-25, danger `{ start 1, perFloor 1 }`, `floorType floor.halls`, strata lengths 3, 3-4, 3-4, 3, 3, 3-4, 3-4 (min 21, max 25, the page's table). Stratum ids exactly as the page names them: `stratum.mycelial_warren`, `stratum.drowned_cisterns`, `stratum.ash_kilns`, `stratum.salt_catacombs`, `stratum.petrified_grove`, `stratum.black_fathoms`, `stratum.hollow_court`. Own `encounters` base (the Old Delve's numbers) and an `unlock` milestone.
2. Placeholder ecologies (in a new `src/content/underfoldStrata.ts` to keep files small): strata 1-3 from the Old Delve families as the page says (Warren: fungi, mossfolk, vermin; Cisterns: bogkin, vermin, tunnel_beasts; Kilns: delvers, constructs, giants); strata 4-7 reuse existing families (restless_dead for the Catacombs, mixed ones below) as stand-ins until their real families exist. No mini-boss on placeholders; each stratum item adds its own.
3. `StratumDef.encounters?: Partial<DungeonEncounterProfile>`, merged field by field over the dungeon's. One resolver `floorEncounters(state, depth)` beside `floorEcology` in `src/sim/floors/dungeon.ts`. `floorDungeon` already hands the encounter code a per-floor `DungeonDef`, so it swaps in the merged `encounters` and the readers (`encounters.ts`, `ood.ts`, `sleep.ts`, `monsters.ts`) need no change. `surgeFloor` in `encounterSurge.ts` reads `runDungeon(state)` and must use the same resolver for the floor it repopulates. The schema reuses the dungeon's `encountersSchema` (exported), so the same validators apply.
4. Starting encounter numbers per stratum from the page (budget 1.4 for strata 1-3, then 1.6/1.8/2.0/2.2; template ramp max 0.3, 0.4, 0.5, 0.55, 0.6; sleep chance 0.25 falling to 0.15; OOD chance 0.05 rising to 0.08). Marked as ETH-166's to tune.
5. Area-scaled floor turn cap: `floorTurnCap(state, floorId)` in `src/sim/floors/rules.ts`. Default cap = `1000 * area / 2048` rounded to 100, where area is `size.w * size.h` of the floor's type (`FLOOR_TYPES.get(floorTypeOf(...)).size`); hand-built text floors keep 1,000. An explicit `RunConfig.floorTurnCap` stays a fixed override (tests and the harness use it). `cond.floor_overstayed` passes `actor.floor`; `floorCapPercent` applies on top as today. 64x32 gives exactly 1,000, so the Old Delve cannot change.
6. Unlock: `DungeonDef.unlock?: Milestone` (the existing `milestoneSchema`), listed by `milestoneTargets()` so the run summary, locked-by text and `isMilestoneOpen` work unchanged; `availableDungeons` treats an unopened milestone as locked. The milestone is `{ kind: 'winRuns', count: 1 }` (Question 3). No new milestone kind and no `RunResult` change. ETH-174 replaces it with an `{ kind: 'unlock' }` grant from the Cartographer.
7. Prepare picker: show the Underfold when open; a stale saved `dungeonId` that is not open already falls back to the first available (`chosenDungeon`).
8. `--dungeon <id>` in `tools/headless/args.ts` and `runOptions.ts` (sets `RunConfig.dungeonId`; unknown id is a usage error). It goes into the report header and JSON args so `--compare` refuses to compare different dungeons.
9. Placeholder floor sizes and the Danger gap (Questions 1 and 2), if approved.
10. The first long-run report in the Log (party 1 and 4, the metrics in the acceptance list; 20 seeds at party 1 and 10 at party 4 unless the harness is slow, with its speed noted).

### Out of scope
Real themes, monsters, floor types (ETH-232/249/250/313), mini-bosses and glyphs (ETH-254), the Cartographer unlock (ETH-174), the difficulty label (ETH-295), Guild Hall Tier III and the contract `dungeon` field (ETH-210), any difficulty tuning, per-dungeon `surge` changes (reported only; ETH-248 fixes), a run-level turn cap and the time-away budget (ETH-128; only the headless run time is recorded), and bonus sections (ETH-302/303).

### Edge cases
- Hand-built `floorTexts` runs and every test with `floorTurnCap` set are untouched (an explicit cap wins).
- A depth override outside 21-25 behaves as `rollStrata` already does (short last stratum, or surplus to the last).
- A stratum with no `encounters` inherits the dungeon's exactly; a partial one (say only `budgetMul`) leaves the rest alone. `sleepChance: 0` in a stratum is a real override (checked with `!== undefined`).
- Return-trip surge on a floor uses that floor's stratum profile, so a 2.2 budget applies on the way up at the bottom.
- Danger above every regular monster's band (Question 1).
- The Old Delve stays 9-12 floors; its runs, saves and snapshots never mention the Underfold.
- Existing profile with a victory but no recorded unlock: it opens at its next run end. New profile: locked, and the picker shows only the Old Delve (no spoiler of the Underfold before the unlock; ETH-295 may add a teaser).

### Affected systems and files
`src/content/dungeons.ts` (def, `unlock`, exported encounters schema), `src/content/strata.ts` (`encounters` field), new `src/content/underfoldStrata.ts`, `src/content/index.ts`; `src/meta/milestones.ts`, `src/meta/prepare/available.ts`; `src/sim/floors/dungeon.ts` (resolver), `src/sim/floors/rules.ts` (cap), `src/sim/combat/encounterSurge.ts`; `src/ui/prepare/components/DungeonPanel.tsx` and the Codex dungeon and stratum renderers (if not already generic); `tools/headless/args.ts`, `config.ts`, `runOptions.ts`; `docs/ARCHITECTURE.md` (stratum encounters, area-scaled cap).

### Hooks for later items
- ETH-248: the cap function, `StratumDef.encounters` and `--dungeon` are the knobs it tunes, and the report format written here is what it repeats.
- ETH-254 and the stratum items: ids and names match the page, so each swaps `ecology`, `floorType`, `miniBoss` and `encounters` in place.
- ETH-210: needs only `dungeon.underfold` with depth min 21 and its unlock.
- ETH-295: the picker row takes extra text, and the public depth range is data.
- ETH-302/303 (bonus sections): not blocked. A section extends a floor beyond its bounds, so the cap helper takes the floor id and can include section area later; nothing here assumes one rectangle per depth outside that function.

### Save impact
- `RunState`: no new fields (merged encounters and cap area are derived from content and the stratum spans already in state). **No `STATE_VERSION` bump** (stays 58, no migration); an Old Delve run saved mid-way loads unchanged.
- Profile: no new slice; the unlock is recorded in the existing `milestones.unlocked` list under id `dungeon.underfold`. **No `SAVE_VERSION` bump, no migration.** A test checks that a save with an earlier victory unlocks at the next run end.
- Cross-domain guards (ARCHITECTURE section 11.6): extend them so `StratumDef.encounters` is range-checked like the dungeon's and `DungeonDef.unlock` is a ref-checked milestone.

### Determinism
- T0: the Old Delve is bit-identical: 20 seeds, 0 state-hash diffs against the base (`npm run sim -- --seeds 20 --compare <base>`). Nothing draws from an RNG that did not before; the resolver returns the dungeon's own object when no stratum overrides (as `floorDungeon` does for ecology). The new dungeon uses only the existing `dungeon/strata` stream.
- A test that the Underfold rolls the same depth and strata for the same seed (Rematch).

### Tests
- Content: `dungeon.underfold` validates (depth sums, ids, refs); all seven strata resolve; `StratumDef.encounters` rejects bad ranges (`base > max`, negatives).
- Sim: resolver merge cases (none, partial, full, `sleepChance 0`); budget differs between strata on a fixed seed and hand-built dungeon; surge reads the floor's stratum profile.
- Cap: 64x32 gives 1,000; 112x56 gives 3,100; rounding to 100; config override wins; `floorCapPercent` multiplies on top; a big synthetic floor is not cut off at 1,000 turns while a small one is.
- Meta: unlock is closed on a fresh profile, opens after a victory, picker lists it, `chosenDungeon` falls back when locked; retroactive unlock for an existing save.
- Harness: `--dungeon` parse (valid, unknown, `--compare` mismatch).
- UI: the Dungeon panel renders one or two rows, no spoiler while locked, radios labelled.
- `npm run check` green.

### Sim checks
- T0: 20 seeds, Old Delve, 0 hash diffs.
- Smoke: `npm run sim -- --dungeon dungeon.underfold --seeds 5 --party 1` and `--party 4`, then the long-run report (Scope 10). No new stuck runs. Nothing is tuned from the numbers; findings go to ETH-248 and ETH-166.

## Questions for Nate

1. **No regular monster exists above Danger 14, but the Underfold reaches Danger 21 to 25.** I checked every def: the highest `danger.max` is 14 (the only 99 is a unique that is hand-placed), so on a placeholder Underfold floors 15 and deeper would spawn no regular monsters (the pool is empty) and the long-run report would understate deep walking, wipes and level growth. Options:
   - A. Accept it and read the report only up to floor 14. Cheapest, but the report cannot show the deep-floor problems this item exists to find.
   - B. Add a placeholder-only `StratumDef.dangerCap` (monsters are drawn as if Danger were at most N, while the encounter budget and templates still use the real Danger). Deep floors become many strong placeholders, which exercises turns, caps and surge. Removed when the real strata land.
   - C. Widen the top existing monsters' `danger.max` in data. This changes taper weights inside the Old Delve and breaks T0, so no.
   Recommendation: B, with the cap at 12 on strata 5 to 7. It keeps T0 and is the only option that makes the report meaningful.

2. **Floor sizes in the skeleton.** The page's sizes (72x36 up to 112x56) arrive with the new floor types in later waves, so on `floor.halls` every placeholder floor is 64x32 and the area-scaled cap never changes anything in the report. Options:
   - A. Keep every placeholder floor at 64x32 and cover the cap with unit tests only. The report then excludes the main long-run risk (big floors).
   - B. Add data-only placeholder halls variants (`floor.halls_72x36` up to `floor.halls_112x56`, same steps, room and loot counts scaled to area) used by the seven strata. Each real floor-type item swaps its stratum's `floorType` in place; the placeholders are deleted at ETH-248.
   - C. Same as B with only two sizes (80x40 and 112x56) to keep the throwaway content small.
   Recommendation: B. It is data only, it makes the first report measure harness speed, map fit (112 columns) and the cap on realistic areas, and it lets ETH-248 trim the deepest size if needed (page decision 1). C is fine if you want less throwaway content.

3. **What does the unlock count?** The item says "the first Old Delve victory", and the milestone vocabulary has no "victory in dungeon X".
   - A. Use the existing `winRuns 1` (any victory). While the Underfold is locked every victory is an Old Delve victory, so this is exactly equivalent, with no new milestone kind and no `RunResult` change. The Cartographer replaces it later (ETH-174).
   - B. Add a `winDungeon` milestone kind and record the dungeon id on the run (new `RunResult` extra and history field). More general but a profile-save change nobody needs yet.
   Recommendation: A. If a later unlock needs a per-dungeon win, add the kind then.

4. **Default harness cap with `--dungeon`.** The harness stops a run at 6,000 party turns (tuned for about 10 floors); the page expects the Underfold to need about 4.8x the Old Delve's walking. Options:
   - A. Scale the default `--cap` by the dungeon's `depth.max` (about 12,500 for the Underfold), print it in the header, and let `--cap` override.
   - B. Leave the default and fail loudly with `--dungeon` unless `--cap` is given.
   - C. Raise `DEFAULT_TURN_CAP` for everyone (changes every existing baseline comparison).
   Recommendation: A. Existing reports stay the same and a plain `--dungeon` works. The sim has no run-level turn cap (I checked), so none is added.

### Thematic ideas (optional, not for this item)
- Warren to Hollow Court as a descent in age: early floors show the miners' marks (lamp hooks, chalk tallies) and deep floors show none, telling the player the party is past anyone who came before.
- A short first-arrival log line per stratum ("The tunnel narrows to a pale throat of roots") so placeholder strata feel distinct before their real monsters arrive.
