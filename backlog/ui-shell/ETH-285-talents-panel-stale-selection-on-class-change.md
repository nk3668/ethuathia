---
id: ETH-285
title: "Clear stale selectedNode in TalentsPanel when switching slot class in PartyPanel"
type: bug
status: idea
priority: P2
milestone: later
epic: ui-shell
size: S
depends_on: [ETH-088]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Scope TalentsPanel's selectedNode to the active class/tree and reset activeTree.id explicitly so switching classes in PartyPanel cannot break Reset.

## Why
`PrepareScreen` mounts `PartyPanel` and `TalentsPanel` side-by-side. Switching a slot's class in `PartyPanel` (`src/ui/prepare/components/PartyPanel.tsx:117-120`) leaves `TalentsPanel`'s `selectedId` (`src/ui/prepare/components/TalentsPanel.tsx:86-88, 182-187`) pointing to the previous class's talent, rendering an incompatible node card and causing `Reset {treeName}` (`TalentsPanel.tsx:400-405`) to call `resetTalentTree(build, node.tree)` on the old class's tree id.

## Acceptance criteria
- [ ] Restrict `selectedNode` in `ClassTalentEditor` to nodes belonging to the current class/active tree (or reset `selectedId`/`treeIndex` when `cls?.id` changes).
- [ ] Call `resetTalentTree(build, activeTree.id)` in `TalentNodeDetail` rather than `node.tree`, and add a Prepare UI test for class switching while a talent is selected.

## Notes
Source: PR #165 (`ETH-088`, finding `S2-02`).
- Files: `src/ui/prepare/components/TalentsPanel.tsx:86-88, 114-140, 182-187, 323-332, 400-405`, `src/ui/prepare/components/PartyPanel.tsx:117-120`, `src/ui/prepare/PrepareScreen.tsx:59-65`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
