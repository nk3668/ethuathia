---
id: ETH-229
title: Dungeon strata - themed bands of 3-4 floors, each ending in a mini-boss floor
type: feature
status: done
priority: P1
milestone: M5
epic: dungeon-gen
size: M
depends_on: [ETH-133]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
A dungeon becomes an ordered list of **strata**: themed bands of 3–4 floors each. A stratum has a theme (monster families and ecology weights, floor type, name and flavor text). Its last floor holds a slot for the stratum's mini-boss, which guards the stairs down. The Old Delve becomes 3 strata, about 9–12 floors.

## Why
Nate (2026-12-08): floor themes should span 3–4 floors, and the last floor of each theme should have a mini-boss that fits it. Strata give the dungeon a shape the player can feel: a new stratum looks and fights differently, and its mini-boss is a peak before the next one. They are also the frame for the second dungeon (M5.5, ETH-230). This replaces "a mini-boss every 3 floors (default)" in `CLAUDE.md` §6.

## Acceptance criteria
- [x] `DungeonDef` lists strata. Each stratum has a theme id, a length range (3–4 by default), an ecology (families and tag weights, the existing `DungeonEcology`), a floor type, and an optional mini-boss slot. Validated at load time.
- [x] Each stratum's length is rolled from the run seed. The dungeon's depth is the sum, and it stays hidden as today (`docs/DIFFICULTY_PHILOSOPHY.md` §5). The Danger curve runs across the whole dungeon, not per stratum.
- [x] The last floor of each stratum calls a mini-boss placement hook near the stairs down. ETH-041 and ETH-052 fill it; until then the slot is empty, or holds the floor's strongest template.
- [x] Entering a new stratum logs a line with its name and shows it in the HUD floor readout ("Floor 5 · The Flooded Galleries"). Each stratum has a Codex entry, filled in on discovery.
- [x] The Old Delve becomes 3 strata (about 9–12 floors, Nate 2026-12-08). Until ETH-042 adds the themes' own monster families, the three strata split today's ecology by Danger band.
- [x] The return trip, surge and out-of-depth spawns still work across strata. Content validation (ETH-143 reachability) counts a monster as reachable if any stratum can spawn it.
- [x] Sim tests: seeded stratum lengths, depth hidden from the UI snapshot, the mini-boss hook fires on each last floor. Smoke run on the new Old Delve shape. T0 can't match main, because depth changes by design: record the T1 shift instead (50 seeds).

## Notes
- The themes' names and monster mixes for the Old Delve go on the M5 design page (`docs/design/m5-foes.html`) for Nate before ETH-042 builds them.
- The Danger curve (`start + (depth - 1) * perFloor`) stays as it is. Spreading it over 9–12 floors instead of 6–10 makes the bottom floors harder, which is the direction ETH-146 asks for.

## Spec

### Data shape (`src/content/strata.ts`, new; `dungeons.ts`)
- A **stratum** is a registered content kind `stratum` (ids `stratum.*`), a `Def` (name, description, hint, tags) plus
  `ecology?: DungeonEcology`, `floorType?: string` (a `floor.*` ref), and `miniBoss?: { monster: string }` (a `monster.*`
  ref, checked by `refs`; absent until ETH-041 / 052 fill it). Registering it as a kind gives it Codex entries, id/ref
  validation and the registry guards for free, and lets the second dungeon (ETH-230) reuse a theme.
- `DungeonDef` gains `strata?: readonly { stratum: string; length: { min: number; max: number } }[]` (bottom last). `length`
  lives on the dungeon, not the theme, so one theme can be 3 floors in one dungeon and 4 in another.
- Validation (zod + refine, load time): each `stratum` id resolves; `length` 1..8 with `min <= max`; no stratum repeated in
  one dungeon; when `strata` is present `depth.min` / `depth.max` must equal the sums of the length mins / maxes (so
  `depth` stays the one number everything else reads); `ecology` / `floorType` / `miniBoss.monster` refs resolve.
  A dungeon without `strata` behaves exactly as today (no stratum, dungeon ecology).
- The Old Delve: `depth { min: 9, max: 11 }`, strata lengths 3-4, 3-4, 3 (see Question 2). Placeholder themes ETH-042
  will rename and re-theme: `stratum.upper_workings` ("The Upper Workings"), `stratum.middle_workings`, `stratum.lower_workings`.
  Today's Old Delve has **no** ecology, so "splitting today's ecology by band" means tag **weights** only, tuned to the bands each
  stratum covers (Danger 1-4 / 4-8 / 7-12): S1 favors `beast` / `small_folk` / `fungus` / `swarm` (x1.5), S2 favors
  `undead` / `construct` (x1.5), S3 favors `giant` / `undead` (x1.5). No `allowTags` / `denyTags`, so every monster's
  Danger band alone still decides if it can spawn and the T1 shift is mostly depth, not pools. `miniBoss` is left off.

### Rolling lengths, hidden
- Total depth is rolled as today (`resolveRunDepth`, stream `dungeon/depth`, so a `config.depth` override keeps working).
  The split into strata is a second, separate draw from `seedState(seed, 'dungeon/strata')`: start every stratum at its
  `length.min`, then hand out the remaining `depth - sum(min)` floors one at a time to a random stratum with room.
  Because the total is rolled first, existing callers of `resolveRunDepth` and the `floors.graph` range invariant keep
  their meaning, and Rematch reproduces both.
- Override edge cases (hand-built tests, `depth` outside the strata sum): below the sum of mins, strata are filled in
  order at their mins and the last one present is cut short (bottom floor still closes the dungeon); above the sum of
  maxes, the surplus goes to the last stratum. Nothing throws.
- `buildDungeon(depth, strata?)` records the result on the graph: `DungeonGraph.strata: { stratum: string; from: number; to: number }[]`
  (1-indexed inclusive depths), `FloorNode.stratum` index not needed. Helper `stratumAt(state, depth)` in
  `src/sim/floors/stratum.ts` (new file; keeps `dungeon.ts` small) returns the entry or `undefined`
  for legacy graphs. Floor index to stratum is purely this lookup; Danger is untouched (`floorDanger` still
  `start + (depth - 1) * perFloor` over the whole dungeon).
- Hidden: lengths, stratum count, `from` / `to` and "is this the last stratum" never reach the UI snapshot, the Codex or the
  adventurer AI. The floors snapshot gains `strata: Record<FloorId, { id: string; name: string }>` containing **only floors
  already arrived at**; `depth` stays `null` until revealed. Stratum Codex text never names a floor count. The secrecy
  guard (ETH-131 style) gets a case: a snapshot before the bottom is reached contains no unreached floor's stratum.

### Mini-boss placement hook
- `STRATUM_BOSS_HOOKS` in `src/sim/registries.ts` (beside `FLOOR_PLAN_HOOKS`), entries `{ id, apply(ctx) }` with
  `ctx = { state, floorId, depth, plan, stratum, stairsDown?: Pos, rng }`. `planFloor` calls them after generation and before
  `FLOOR_PLAN_HOOKS`, only when the floor is the last of its stratum (`depth === entry.to`) and is a generated floor (not hand-built
  `floorText`). `stairsDown` is the plan's down-stairs tile (absent on the bottom floor, where the hook gets the plan's far
  end instead). `rng` is `seedState(seed, 'stratum/boss/' + floorId)`, so placement never moves other draws. The hook may append to
  `plan.spawns`. The default registered hook is a no-op (Question 1); ETH-041 / 052 register the real one and read
  `stratum.miniBoss`.
- The hook runs at planning, deterministic from the seed, and its only output is plan edits, so floor determinism
  (build order never matters) is preserved.

### Entry log, HUD, Codex
- First arrival on a stratum's first floor (including floor 1 at turn 0) logs, in the Discovery channel, "The party enters
  <name>." (floors domain arrival path; one line per stratum per run, tracked by deriving "first arrival" from `arrived`).
  It also marks the stratum discovered for the Codex.
- TopBar readout becomes `Floor 5 · <Stratum name>` (and `Floor 5/9 · ...` once depth is revealed), with the
  tooltip carrying the stratum flavor line. Name comes from the snapshot `strata` map for the followed party member's floor; no map
  entry (legacy, hand-built) shows the old label.
- Codex: a `stratum` entry kind, undiscovered until entered (glyph/hint style as others, `hint` as the clue). It lists the
  theme's name, flavor, and (once ETH-042 lands) monster families met there. Extend the Codex discoverability guard and
  the tooltip coverage test with it (CLAUDE.md §9 guard rule). New mechanic text: log line, HUD tooltip, Codex.

### Save / STATE_VERSION
- `DungeonGraph.strata` is new serialized state: `STATE_VERSION` 50 to 51 with a migration `50 -> 51` setting
  `dungeon.strata = []` on old states (legacy = no strata, behaves as before). The `floors.graph` invariant checks the depth range
  only when `strata` is non-empty, since a pre-change run (rolled 6-10) lies outside the new 9-12 range. Run saves from the old
  version keep their depth; Rematch of an old report's seed on the new version rolls a different dungeon (documented in
  the Log). No profile/meta change.

### Return trip, surge, out-of-depth
- Add `floorEcology(state, depth) = stratum.ecology ?? dungeon.ecology` and use it wherever floor spawning reads
  `dungeon.ecology` today: initial population (`encounters.ts`), respawns (`monsters.ts`), return-trip surge (`encounterSurge.ts`),
  patrols (`encounterPatrols.ts`), caches (`items/caches.ts`) and OOD (`ood.ts`, so an OOD pick respects the floor's
  theme). A stratum ecology **replaces** the dungeon one (Question 4). Surge stays anchored to the dungeon's bottom Danger
  (`floorDanger(state, dungeonDepth)`), so it still pulls from the deepest band, but picks within each floor's stratum
  weights; weights-only ecologies can never empty a pool, so the existing fallback pool is untouched.
- A stratum's `floorType` (default the dungeon's) feeds `planFloor` / `floorTypeOf`. Every id is `floor.halls` today, so no visible change.
- Voluntary Retreat and the constant-respawn flag are untouched.

### ETH-143 reachability (`tools/content-reachability.ts`, `floorsOf`)
- Replace "floors 1..depth.max with the dungeon ecology" with a floor per possible stratum span: for each stratum, the floors
  `(sum of earlier mins) + 1 .. (sum of earlier maxes) + its max`, each with the stratum's ecology and the dungeon-curve Danger, so
  "reachable" means some stratum on some roll can spawn it. Dungeons without strata are unchanged. Strata with a `miniBoss`
  count that monster as reachable (no `handPlaced` needed) and add a problem if an authored stratum is used by no dungeon.

### Tests (`test/sim/strata.test.ts`, plus edits)
- Content: schema rejects unknown refs, sum mismatch, duplicate stratum, bad lengths; the Old Delve has 3 strata and registers.
- Rolling: same seed gives the same lengths; across 200 seeds every length stays in range and the total in 9-12; every
  allocation reachable (both a 3 and a 4 appear); override edge cases (depth 2, depth 20) do not throw and still sum to the depth.
- Mapping: `stratumAt` covers each floor exactly once, strata are contiguous, last `to` equals depth.
- Hidden: snapshot has no unreached floor's stratum and no lengths; `depth` is still null before the bottom.
- Hook: a test hook registered in `STRATUM_BOSS_HOOKS` fires exactly on each stratum's last floor (once per built floor,
  not on hand-built floors, with the right `stairsDown`), and a build-order shuffle yields identical plans.
- Log / HUD / Codex: entry line once per stratum, on floor 1 at turn 0; TopBar label; Codex entry locked then unlocked.
- Ecology: floor ecology resolves from the stratum with dungeon fallback; surge on the return trip still builds waves in
  every stratum on a hand-built map.
- Migration 50 to 51, invariant on a legacy graph; reachability test updated and a case where a monster only a later
  stratum can spawn is still reachable. Existing `hiddenDepth.test.ts` ranges (6-10) move to 9-12.

### Harness plan (`DIFFICULTY_PHILOSOPHY.md` §9)
- T0 cannot match main: depth changes by design. Instead run the same 20 seeds on `m5-wave-2` and on the branch and confirm
  only depth-driven fields move (turns per floor, floors explored per floor Danger stay close for floors 1-6).
- T1: 50 seeds, win %, depth reached, death causes, Renown per run, before (`m5-wave-2`) vs after; record the shift in
  the item Log (and §9 if a number is worth keeping). Expect lower win rate and higher Renown per run (deeper, bottom Danger 9-12 vs 6-10).
  Balance is deferred (the later balance capstone), so the shift is recorded, not tuned. Plus a smoke run of the new shape.

## Questions

1. **DECIDED (Nate 2026-12-08): empty slot.** Empty slot or strongest template as the mini-boss fallback? Recommend empty (the no-op hook): promoting the strongest
   template would add a combat difficulty change the T1 comparison cannot separate from the depth change, and ETH-041
   replaces it anyway. The hook is proven by a test hook.
2. **DECIDED: three strata of 3-4 each, depth 9-12.** Old Delve lengths? Recommend 3-4, 3-4 and a fixed 3 (depth 9-11, matching Nate's "about 9-11"). Three 3-4 strata would
   give 9-12.
3. **DECIDED: registered `stratum.*` kind.** Stratum as a registered content kind (`stratum.*`, shared by dungeons) or inline in `DungeonDef`?** Recommend registered:
   Codex entries, ref validation and reuse for ETH-230 come from the existing kind machinery. Cost: one more content kind
   to register in the validators and guards.
4. **DECIDED: replace, weights-only placeholders.** Stratum ecology replaces or merges with the dungeon ecology, and are placeholders weights-only?** Recommend replace (a stratum
   that sets an ecology owns it, so ETH-042 can allow/deny tags freely), with placeholders that use `tagWeights` only so the
   Danger band still decides what can spawn.

## Log
- 2026-12-08: Started (status in-progress). Spec written; waiting on answers to Questions before building.
- 2026-12-08: Created in M5 planning from Nate's feedback (themes span 3–4 floors, with a themed mini-boss on the last floor).
- 2026-12-08: Built (Nate's answers: empty mini-boss slot, three strata of 3-4 each so the Old Delve is 9-12 floors, registered `stratum.*` kind, stratum ecology replaces, weights-only placeholders). Deviations from the spec: the bottom floor's hook gets no `stairsDown` (nothing to guard); `stratumEntered` is a new floors event (log line, Codex discovery) and is not emitted for hand-built floors, which have no theme; the snapshot's `strata` map is keyed by depth and holds only reached floors. `npm run check` green. Harness vs `m5-wave-2` (fresh profile, solo Vanguard): 20 seeds win 100% -> 85%, depth mean 7.6 -> 10.65, turns (all) 2714 -> 4124, stuck runs 2 -> 9. T1, 50 seeds: win 100% -> 84% (7 wipes, 1 turn-cap), depth mean 7.78 -> 10.52, turns (all) 2787 -> 4104, Renown banked/run 730 -> 1221, Trophies at risk 493 -> 1071, level 8.5 -> 12.0, runs with stuck 7 -> 28. Isolation: the same shape with strata of 2-3 floors (depth 6-9, like the old 6-10) gave win 98%, runs with stuck 7 vs 7 and turns -2.7%, so the strata and the weights-only ecology move nothing; the shift is the extra depth (Danger 9-12). Balance is deferred (recorded only). The Rematch UI test now needs a 60 s timeout because runs are about 50% longer.
- 2026-12-08: Done (PR open into m5-wave-2). Review follow-ups fixed: legacy-only invariant skip, Codex lists only entered strata with position-neutral placeholder names (Nate: soften the depth leak), no mini-boss hooks when monsters are off, migrated runs show the old 6-10 range, reachability ignores mini-boss slots until ETH-041. Check green (one load-sensitive headless test passed alone). T1 50 seeds vs m5-wave-2: win 100% -> 84%, depth 7.78 -> 10.52, stuck runs 7 -> 28, flights per run 2.6 -> 16.9; strata at the old length are neutral, so the shift is the extra depth (no tuning, balance deferred to ETH-166).
