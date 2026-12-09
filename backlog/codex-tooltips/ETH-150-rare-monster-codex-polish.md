---
id: ETH-150
title: Codex polish for rare monsters: a faster-reveal hint and a lore-tier content warning
type: feature
status: done
priority: P3
milestone: M5
epic: codex-tooltips
size: S
depends_on: [ETH-144]
created: 2026-11-24
updated: 2026-12-09
---

## Summary
Tell the player when a monster's Codex entry reveals faster than usual, and warn content authors
when a rare monster's lore tier is set too high to reach.

## Why
ETH-144 lets a def override its kill tiers (`codexTiers`), but nothing tells the player why one entry
unlocks at 1/2/3 kills while others need 1/10/50. And a rare spawn left on the default 50-kill lore
tier keeps its lore hidden in practice. `CLAUDE.md` §1 ("Readable") and §8 (Codex).

## Acceptance criteria
- [x] A monster with `codexTiers` shows a short note on its Codex page and tier summary (e.g. "Rare:
      reveals faster"), with a tooltip giving its thresholds.
- [x] Content validation warns (named def, reason) when a monster's spawn weight is ≤ 3 and its
      effective lore tier is above 10. Uniques flagged `handPlaced` (ETH-143) are judged by their own tiers.
- [x] Tests for both. `npm run check` passes.

## Notes
- Thresholds (weight ≤ 3, lore > 10) are a starting point; tune with ETH-041 and ETH-109 content.
- Found by the ETH-144 agent (out-of-scope list).

## Log
- 2026-11-24: Created from the ETH-144 review (Nate approved filing).
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-09: Started (Wave 4 fill-in). Spec and questions added; waiting for the orchestrator's go-ahead.
- 2026-12-09: Implemented per the spec and Nate's decisions: rareTierNote + Codex note, rareLoreWarnings + non-failing warnings in validate-content, docs line, tests. npm run check green (load-sensitive headless/runSummary/workerHost tests rerun alone and pass). Real content gives no warnings. Marked done by the orchestrator.

## Spec

**Files**
- `src/content/monsters.ts`: add `rareTierNote(def)`, which returns `{ text: 'Rare: reveals faster', hint }` only when the def has its own `codexTiers` (otherwise `undefined`). The hint lists the thresholds. One reader, like `killTiersFor`.
- `src/ui/codex/types.ts`: optional `tierNote?(def)` on the renderer, returning `{ text, hint } | undefined`.
- `src/ui/codex/renderers/monster.tsx`: implement `tierNote` from `rareTierNote`.
- `src/ui/codex/CodexPanel.tsx`: in the "Knowledge" row of the encounter record, show the note after the tier summary as plain text (never color alone) with a `title` tooltip: "Rare: reveals faster. Basics at 1 kill, full stats at 2, lore and drops at 3 (most monsters need 1 / 10 / 50)." `Explain.tsx` has no tier line today, so it is left alone.
- `tools/content-reachability.ts` (it already has `monsterWeightAt` and the floor list; `src/content` cannot import the sim): add and export `rareLoreWarnings(input)`.
- `tools/validate-content.ts`: add `warnings: string[]` to `ContentReport`. `formatReport` prints them under "N warning(s)"; they never change the exit code, so a warning can't fail `npm test`.
- `docs/ARCHITECTURE.md` content guidance: one line on the warning and its thresholds.

**Warning rule.** For each monster with `handPlaced !== true`, warn when its weight is <= 3 AND `killTiersFor(def).lore > 10`. Text: "monster.x: rare spawn (weight <= 3) keeps its lore at N kills; set codexTiers (e.g. 1 / 3 / 10) so the player can see it". Hand-placed defs (uniques, summons, fixtures) are skipped; they set their own tiers under ETH-041. Thresholds are exported consts (`RARE_WEIGHT_MAX = 3`, `RARE_LORE_MAX = 10`) so ETH-041 and ETH-109 can tune them.

**Weight meaning.** `MonsterDef.weight` alone misleads now: ecologies multiply it (`tagWeights`, a named monster key, `allowTags`) and the Danger taper lowers it. Proposal: effective weight = the highest `monsterWeightAt(def, danger, ecology)` over every floor of every dungeon and stratum (the floor list ETH-143 builds). A monster is rare if even its best floor is <= 3. Defs that never spawn are already reported by ETH-143 and are skipped.

**Current content.** Two monsters have def weight 3: `monster.grave_cantor` and `monster.shoring_post_brace`. Both reach an effective 4.5 on their best floor (ecology boosts of 1.5x), so under the effective rule nothing trips and no content changes. Under the plain def-weight rule both would trip; the fix would be `codexTiers: { basics: 1, stats: 3, lore: 10 }` on each.

**Tests**
- `test/content/codexTiers.test.ts`: `rareTierNote` is undefined without `codexTiers` and set with them; the hint carries the three thresholds.
- `test/ui/codexTiers.test.tsx`: a fixture monster with `codexTiers` shows "Rare: reveals faster" and the tooltip with its thresholds; a default monster shows neither.
- `test/content/rareLore.test.ts`: weight 2 with default tiers warns, naming the def and reason; weight 2 with `lore <= 10` is quiet; weight 5 is quiet; a `handPlaced` weight 2 is quiet; an ecology that boosts a weight-3 def above 3 is quiet and one that cuts it below 3 warns. The registered content gives zero warnings.
- `test/tools/validate-content.test.ts`: `formatReport` lists warnings, and `main` returns 0 with only warnings.
- No new content kind, so no new section 11.6 probe. `npm run check` must stay green.

## Decisions (Nate, 2026-12-09)
All four recommendations approved: (1) effective weight (best floor, ecology and Danger taper); (2) the note shows for any def with `codexTiers`; (3) warnings live in a separate non-failing list; (4) no live `codexTiers` on `grave_cantor` or `shoring_post_brace`.

## Questions (answered above)
1. Weight: effective (best floor, ecology included) or plain `def.weight`? Recommend effective. It matches how monsters actually spawn, and the real content (two weight-3 defs at 4.5) trips nothing. With plain weight both trip and need `codexTiers` 1 / 3 / 10.
2. Show "Rare: reveals faster" for any def with `codexTiers`, or only when a tier is below the default? Recommend any def with `codexTiers`: simple, and a slower override would be a content bug anyway.
3. Add a non-failing `warnings` list to `ContentReport` instead of failing as a problem? Recommend yes: the thresholds are a starting point (the item says so), and a hard failure would block unrelated work.
4. Give the two weight-3 defs a modest `codexTiers` (e.g. 1 / 5 / 25) as a live preview? Recommend no: leave content untouched, prove the note on fixtures like ETH-144, and leave real uses to ETH-041 and ETH-109.
