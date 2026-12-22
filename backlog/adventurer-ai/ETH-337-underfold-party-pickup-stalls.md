---
id: ETH-337
title: Trace four-member pickup stalls on deep Underfold floors
type: spike
status: in-progress
priority: P2
milestone: M5.6
epic: adventurer-ai
size: S
depends_on: [ETH-248, ETH-319, ETH-330]
created: 2026-12-17
updated: 2026-12-21
---

## Summary
Determine why pickup accounted for 56 of 117 stuck events in the ten four-member runs reported in ETH-248. Identify whether those events cost progress or reflect expected queueing.

## Why
The ETH-248 final report explicitly suggests a follow-up. ETH-319 corrected remembered item properties. ETH-327 proposes a guard for declined items, but the cause of the measured stalls has not been established.

## Acceptance criteria
- [ ] Rerun the ten-seed party-of-four Underfold sample with `--stuck-by-rule`, recording the revision and comparing the counts by floor and rule.
- [ ] Trace at least one recurring pickup case if present, including occupancy, pack limits, item memory and the real pickup decision. Keep unidentified properties secret.
- [ ] Record a minimal reproduction and route any confirmed fix to the appropriate ticket, or document why no change is needed.

## Notes
Start at `src/sim/items/rules.ts:336–350` and `src/sim/ai/engine.ts:375–391`. The historical sample predates the final Kilns layout. Avoid treating its counts as a current baseline or changing the global timeout without evidence.

## Spec (approved by Nate, 2026-12-21)
1. **Measure** on the wave base with `--stuck-by-rule`, 10 seeds each: the ETH-248 sample (Underfold, party of 4, fresh preset) and ETH-166's `uf_ready` setup. Record the revision and the counts by rule and floor. The old figures are history, not a baseline.
2. **Trace** recurring cases: position, occupancy, pack weight and limit, item memory and the real pickup decision. Classify each as lost progress or harmless, with the turns it cost. Causes to test:
   - Working counted as stuck: `checkProgress` (`src/sim/ai/engine.ts`) sees only position and explored tiles, so sorting a loot pile for 10 decisions may report a stall while making progress.
   - Two members trading the same items: one drops what the other wants.
   - Queueing for a tile an ally stands on (`followMap`).
   - Memory and the real item still disagreeing (would go to ETH-327).
3. **Reproduce** the main cause on a small hand-built map with a fixed seed.
4. **Checkpoint with Nate.** A proven cause with a small fix gets a short fix spec for his approval and is built here, with the reproduction as its regression test. A larger fix becomes a new item. If no change is needed, record why.

**Limits:** no change to `STUCK_TURNS` or other global timeouts without evidence. Unidentified properties stay secret in traces and notes. Temporary tracing stays out of the PR.

**Peer review:** Low if it ends as findings only, High if it changes AI rules.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#290](https://github.com/nk3668/ethuathia/pull/290), [#279](https://github.com/nk3668/ethuathia/pull/279).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Started in M5.6 Wave 2 (with ETH-361) on `eth-337-pickup-stalls`, from `m56-wave-2`. Nate approved the spec: a small proven fix may be built here after he approves it.
