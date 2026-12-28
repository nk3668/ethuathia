---
id: ETH-455
title: Include live-run discoveries in Stratum Codex Other way field
type: bug
status: idea
priority: P3
milestone: later
epic: codex-tooltips
size: S
depends_on: [ETH-298]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Include live-run discoveries (`useDiscovered()`) when computing the Stratum Codex `Other way` field so discovering an alternate stratum mid-run immediately shows its paired branch.

## Why
`otherWays(id, profile)` in `src/ui/codex/renderers/stratum.tsx:7-13` only checks `profile?.codex.entries[stratum]`, unlike `CodexPanel`, `Explain`, and `FamilyMembers` which merge live `simStore.discoveries`. When a player enters an alternate stratum (e.g., `The Chandlery`) for the first time with its usual sibling (`The Lampless Galleries`) already banked, both strata appear discovered yet neither displays `Other way` until the run ends.

## Acceptance criteria
- [ ] Pass merged live + banked discovery state (`useDiscovered()`) into `stratum.tsx`'s `otherWays` check (via `CodexPanel.tsx`, `Explain.tsx`, and `types.ts`) so discovering an alternate stratum mid-run immediately displays `Other way` in Codex and `<Explain>` tooltips.
- [ ] Add a UI test discovering `stratum.chandlery` live mid-run with `stratum.middle_workings` banked and asserting `Other way` renders before run end.

## Notes
Preserve secrecy: `Other way` must still stay hidden unless both strata in the pair are discovered (banked or live).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #408 / #409, ETH-298).
