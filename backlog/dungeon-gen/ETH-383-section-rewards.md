---
id: ETH-383
title: Let the party use a bonus section's reward, and ready the game for live section types
type: feature
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-116]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
The groundwork ETH-304 and ETH-305 share: the AI uses a section's reward, the stance decides what happens after it, and tests and tools no longer assume that no section type exists.

## Why
The baseline only seeks fountains, so a party would walk past the vault's chest and the Grove's keepers. Building this once keeps the two section items independent of each other. See the [bonus sections page](../../docs/design/m56-bonus-sections.html).

## Acceptance criteria
- [x] `BonusSectionDef.reward` names the section's `encounter.*`, with a reference check. The test section has one.
- [x] During a visit the party walks to a reward it has seen and uses it, below combat, fleeing and healing. The trace says so.
- [x] After the reward is used, the lead's stance decides: *Steady* and *Plunder* explore the rest, *Cautious* and *Reckless* leave. Items already seen can still be fetched. The Codex text of each stance and the trace say so.
- [x] The "no fountain here" refusal is general, `spawn` outcomes get a log line, and an encounter can word its own item grants.
- [x] Every test holds with and without live section types. The harness can switch sections off and open every live type.
- [x] Runs without an open section replay exactly as before (T0).
- [x] `docs/ARCHITECTURE.md` and the bonus sections page are updated.

## Spec (approved by Nate, 2026-12-22)
- **Rule:** one more row in `SECTION_BASELINE`, evaluated just before `act.visit_section` and indexed after the existing section rows, so no other rule's index moves. It reuses `resolveUse` (`encounterRules.ts`) and the errand mode of `visitBar`.
- **Only on a visit:** it reads the party's memory and never seeks a reward outside an opened section, while heading out, behind a possessed lead, or for a stance that never enters.
- **After the reward:** a per-stance setting in `src/content/sectionRules.ts`, read by `checkSectionVisit`. Leaving sets the stage to `done`. A stance changed later counts from then on. It follows the reward being used by anyone, a possessed member included.
- **Save impact:** none expected. No `STATE_VERSION` bump.
- **Tests:** each stance on the same seed, a stance change after the reward, a possessed user, an enemy in sight, reload before and after, a return visit, and no use of a reward outside a visit.

## Notes
- Peer review: High (AI rules, shared types).
- No section type goes live here. ETH-304 and ETH-305 do that.

## Log
- 2026-12-22: Created in the Wave 14 planning with Nate, who chose a small setup PR ahead of ETH-304 and ETH-305 over giving the work to one of them. Started on `eth-383-section-rewards`, from `m56-wave-14`. Sonnet builder, Opus review. Nate allowed merging this wave's item PRs into `m56-wave-14` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#357](https://github.com/nk3668/ethuathia/pull/357). 4,380 tests pass. T0 over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready` matches the wave base in every state hash.
- 2026-12-22: A fresh-context Claude review reproduced three defects, all fixed: Reckless could leave a reward it had seen once the rest of the section was explored; items inside were stranded for Cautious and Reckless when the player claimed the reward first; and the walk to the reward ignored damaging ground and remembered threats. The orchestrating session checked the fixes; there was no second review round.
- 2026-12-22: For ETH-304 and ETH-305: set `reward` on the section type; `grantText` words an item grant (no article before `{item}`); the trace reads verb plus "the" plus the encounter's name. Each new gate glyph needs a row in `docs/VISUAL-DESIGN.md` §4.1, and other new features go in the list in `test/content/content.test.ts`. The design page's artifact is republished when the wave closes.
