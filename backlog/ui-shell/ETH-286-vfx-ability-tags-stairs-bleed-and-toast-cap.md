---
id: ETH-286
title: "Fix ability VFX tags, cross-floor tookStairs VFX bleed, and ChronicleToast cap stall"
type: bug
status: idea
priority: P2
milestone: later
epic: ui-shell
size: M
depends_on: [ETH-223]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Check abilityTags for helpful VFX, isolate pre-stairs events in multi-step VFX batches, and track ChronicleToast by entry identity past 200 entries.

## Why
Three P2 regressions affect `ETH-223` combat feel & awareness: (1) `extractVfxFromEvents` (`src/ui/map/vfxExtract.ts:281`) checks `def.tags.includes('heal' | 'buff')` instead of `def.abilityTags`, rendering heal/buff casts with hostile/spell VFX; (2) `extractVfxFromEvents` (`vfxExtract.ts:83-115, 168-259`) ignores `tookStairs` across multi-step `PacedRunner` batches, bleeding Floor A moves and callouts onto `snap.floor.id`; and (3) `ChronicleToast` (`src/ui/shell/ChronicleToast.tsx:37-78`) compares `entries.length > lastCountRef.current` with `key={toast.index}`, permanently stopping toasts once `CHRONICLE_LIMIT` (200) is reached.

## Acceptance criteria
- [ ] Check `def.abilityTags` in `extractVfxFromEvents` so `heal` and `buff` abilities emit `'helpful'` rays and pulses.
- [ ] Track actor floor transitions across `tookStairs` in `extractVfxFromEvents` (and/or tag floorless events) so Floor A events neither mutate `livePos` nor render on Floor B.
- [ ] Track the latest chronicle entry identity and assign a monotonic toast key in `ChronicleToast` so toasts continue firing when `chronicle.entries` stays capped at 200.

## Notes
Source: PR #191 (`ETH-223`, findings `S5-01`, `S5-02`, `S5-03`).
- Files: `src/ui/map/vfxExtract.ts:83-115, 168-259, 278-301`, `src/sim/host/paced.ts:100-104, 134-180`, `src/sim/coreEvents.ts:24-29`, `src/ui/shell/ChronicleToast.tsx:37-78`, `src/sim/run/chronicle.ts:22, 121-125`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
