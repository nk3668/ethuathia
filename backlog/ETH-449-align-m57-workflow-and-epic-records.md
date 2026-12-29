---
id: ETH-449
title: Align agent peer-review rules and reconcile post-M5.6 epic records
type: chore
status: ready
priority: P2
milestone: M6.1
epic: none
size: S
depends_on: []
assignee: antigravity
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Align `backlog/WORKFLOW.md` Steps 5–6 and `AGENTS.md` with the 2026-12-25 High-only peer-review rule, and reconcile post-M5.6 `_epic.md` and `INDEX.md` bookkeeping drift.

## Why
Commit `3af8cba1` updated `WORKFLOW.md:146-152` and `PR-FINISH.md:84-93` so Medium and Low items require no peer review or go-ahead, but `WORKFLOW.md:75-85` (Steps 5–6) and `AGENTS.md:15` still unconditionally require independent review on all items (and line 81 still cites `m54`). In addition, several post-M5.6 PRs (#398, #411, #417, #418) left `_epic.md` checklists, `INDEX.md` epic milestone lists, and `ETH-028`'s PR citation out of sync.

## Acceptance criteria
- [ ] Update `backlog/WORKFLOW.md:75-85` (Steps 5–6) and `AGENTS.md:15` to match the 2026-12-25 High-only peer-review rule in `WORKFLOW.md:146-152` and `PR-FINISH.md:84-93`, and remove the stale `m54` example on line 81.
- [ ] Reconcile post-M5.6 `_epic.md` and `INDEX.md` bookkeeping drift: check off `ETH-309` and add `ETH-412` in `saves-platform/_epic.md`; add `ETH-422` to `codex-tooltips/_epic.md` and `ETH-423` to `bestiary/_epic.md`; align epic `milestones:` lists across `INDEX.md` and `_epic.md` (`combat-items`, `tools-balance`, `ui-shell`, `town-meta`); record PR `#418` in `backlog/quests/ETH-028-contract-slots-upgrade.md`'s Log.
- [ ] Verify every touched item and `_epic.md` matches `INDEX.md` / `DONE.md`.

## Notes
`ETH-391` / `ETH-419` deduplication was completed when opening the [M5.7 merge review](M5.7-REVIEW.md) items. Distinct from [ETH-346](ETH-346-reconcile-m55-review-records.md), which covers older M5.5 records.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](M5.7-REVIEW.md) (PR #398, #403, #406, #411, #416–#418).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: The M6.1 planning change rewrote `WORKFLOW.md` steps 4 to 6 and the Codex line in `AGENTS.md` for the High-only rule and removed the `m54` example. Check the first criterion against that; the record keeping is still to do.
