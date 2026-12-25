---
id: ETH-298
title: Add route preferences and stance choices at forks
type: feature
status: done
priority: P2
milestone: M5.7
epic: town-meta
size: M
depends_on: [ETH-297, ETH-413, ETH-414]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Let the stance or a route preference from Prepare decide the way at a fork.

## Why
Let players plan a route in town and understand the party's choice. The approved design is `docs/design/m57-route-forks.html` (ETH-377), "How the party chooses".

## Acceptance criteria
- [x] With no preference, the lead's stance decides, as in the page's table. Steady takes the usual stratum.
- [x] One route preference on Prepare: follow the stance (the default), always the usual stratum, always the alternate, or favor one route type. If the favored type isn't offered, the stance decides.
- [x] The choice uses only what the signs say. The trace and log give the reason. Idle play never waits, and auto-restart and Rematch keep the preference.
- [x] Two different preferences on the same seed take different routes.
- [x] Decide in the spec whether Reach entry gets a per-type override too (open since ETH-293).
- [x] The Codex and Prepare show an alternate stratum beside the one it replaces, once discovered (moved from ETH-297).
- [x] Turns on the Old Delve fork in live runs. T0 identity check over 20 seeds with forks off, and a short smoke run with them on. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-24)

### Outline
- **Adds:** a real choice at a fork. The lead's stance decides, or a route preference set on Prepare.
- **Main parts:** the choice rule and its reasons, the Prepare setting, alternates in the Codex and on Prepare, and turning on the Old Delve fork.
- **The player sees:** from now on every Old Delve run has a fork below its first mini-boss, to the Lampless Galleries or the Chandlery, each with a route type.
- **Out of scope:** scouting (ETH-417), clicking a sign (ETH-418), Underfold forks (ETH-416), a Reach setting, and balance (ETH-378).

### How the party chooses
A member who goes down a staircase, possessed or not, still settles the route for everyone. Until then the party plans on one staircase, in this order:
1. **The route preference:** the usual stratum, the alternate, or the branch of the favored route type.
2. **The lead's stance**, when the preference is to follow it or the favored type isn't offered:

| Stance | First choice | Second choice | Otherwise |
|---|---|---|---|
| Steady | The usual stratum | – | – |
| Cautious | Quiet Way | Provisioned Way | The usual stratum |
| Delve | Quiet Way | – | The usual stratum |
| Plunder | Laden Way | Wakeful Way | The usual stratum |
| Reckless | Blooded Way | Wakeful Way | The usual stratum |
| Fall back | Never goes down | – | – |

- The lead is the first living member on the fork floor, as for Reaches. If nobody is there, it is the first living member.
- Changing stance mid-run changes the plan until someone goes down. The preference can't change during a run.
- **Only what the signs say:** while the signs are unread (stairs known only from a map), the party heads for the usual staircase whatever the preference. Seeing either one reads both signs, and the party then goes to the one it wants, a few steps away.
- Nobody waits for input. No other AI rule changes.
- The table is content (`src/content/`), beside the Reach rules, and each stance's Codex text states its row.

### Reasons
- **Trace**, on the walk to the stairs: "Plunder prefers the Laden Way", "Route preference: always the other stratum", "Route preference: the Quiet Way isn't offered, so Steady takes the usual stratum".
- **Log**, when the route is settled: "The party takes the stairs to The Chandlery. Plunder prefers the Laden Way." If the member who went down took the other staircase: "Mira leads the party down to The Chandlery."

### Prepare
- One setting, **Route at a fork**, in the Dungeon panel: Follow the stance (default), The usual stratum, The other stratum, or Favor a route type.
- It appears once the party has read a sign in any run (Nate, 2026-12-24), for a dungeon that has a fork. It lists only the route types found so far, with their risk and reward, and one faint line while some are missing.
- Until it appears, the stance decides. The preference is shared by all dungeons.
- It is a new section of the saved Prepare choices, so auto-restart and Rematch keep it. An older save, or a value that is no longer valid, starts at Follow the stance. `SAVE_VERSION` doesn't change.
- Reaches get no setting of their own. The stance keeps deciding (Nate, 2026-12-24).

### Alternates in the Codex and on Prepare
- Once both strata of a fork are discovered, each one's Codex entry names the other as the other way at that fork, and the Dungeon panel shows them side by side.
- With only one discovered, nothing says there is another. Neither place gives a floor number or a length.

### Turning on the fork
- The Old Delve names the Chandlery as the Lampless Galleries' `alternate`, and its `STAGED_FORKS` entry goes.
- **Side effect:** the Galleries now have a route type every run too, so ordinary Old Delve runs change even for a Steady party.
- The Wickfolk, the Chandlery and the route types appear in the Codex as hints, through the check from ETH-414.
- Tests that expect today's Old Delve runs either switch forks off or get new expected values. The PR lists each one that changed.

### State and tools
- `RunConfig.routePreference` replaces `forkRoute`. The config is part of the saved state, so `STATE_VERSION` goes 63 to 64, with a migration that turns an old `forkRoute` into the matching preference.
- The harness gets `--route-preference` in place of `--fork-route`, and `--forks none` to switch a dungeon's own forks off. Reports already give the route taken.

### Edge cases to test
- Every stance with each pair of route types, and every preference, including a favored type that isn't offered.
- Two preferences on one seed take different routes. The same seed and choices give the same run, on Rematch and after save and load.
- The lead dies, flees or leaves the floor on the way to the stairs. The stance changes there. The party is split over two floors.
- A possessed member takes the staircase the party didn't plan on.
- Stairs known only from Lay of the Land or survey notes.
- Fall back on the fork floor, before and after the choice.
- No snapshot, event, trace or log line gives the hidden depth, a stratum's length, or a sign nobody has read.
- Prepare before and after the first sign, with some route types missing, and with an old save.

### Gates
- `npm run check`.
- T0 identity over 20 seeds in both dungeons, the Old Delve with `--forks none`, holding the state version number at 63 in a scratch copy.
- A 20-seed Old Delve smoke run on the default settings, and one with the alternate preferred.
- **Stuck runs:** ETH-414 saw stuck detection fire in 8 of 20 Chandlery runs, against 5 of 20 on the usual route. Trace the cause on those seeds before the fork goes live. If it is a real loop, bring it to Nate.
- Browser check of a fork from sign to descent, the Prepare setting and the Codex.
- Peer review: **High** (AI, saves and existing test expectations).

## Notes
Peer review: High (AI and saves). Scouting is ETH-417 and click-to-choose is ETH-418.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: whether section entry gets a per-type override is now decided here.
- 2026-12-22: Moved to M5.7 (Nate) with ETH-297.
- 2026-12-24: Rewritten to the design Nate approved in ETH-377. Scouting split off as ETH-417. Wave 3.
- 2026-12-24: Takes over showing alternates in the Codex and on Prepare from ETH-297 (Nate). It also replaces the `RunConfig.forkRoute` stand-in from ETH-297.
- 2026-12-24: Claimed by Claude for M5.7 wave 3 (with ETH-415), wave branch `m57-wave-3`. Nate decided that the preference shows after the first sign is read, and that Reaches get no setting of their own. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec. Branch eth-298-route-preferences off m57-wave-3, worktree .claude/worktrees/eth-298.
- 2026-12-24: Built in 3cae94cb, a9d89fc1 and 6cb0dbe6, PR #408 into m57-wave-3. Reaches get no per-type override, as Nate decided in the spec.
- 2026-12-24: Stuck runs: detection fires 18 times on each route (9 of 20 runs on the default, 8 of 20 on the alternate), and only 1 of the alternate's 18 is on a Chandlery floor. The two seeds traced are loops in the existing AI, not the fork. Nate had the flee and rush-caster loop filed as ETH-420.
- 2026-12-24: Fresh Claude review, no blockers. Small findings fixed in 5b526beb: `--forks none --compare` against an older ref, a stronger trace test, comments, docs and test tidying.
- 2026-12-24: Results: typecheck and lint pass, 5,454 tests pass at 5b526beb, and T0 over 20 seeds is the same in both dungeons at 6cb0dbe6 (the later commit changes only a comment in `src/sim`). Browser check done from sign to descent, with the Prepare setting, Rematch and the Codex.
- 2026-12-24: Nate gave the merge go-ahead without an outside review, after a Codex or Gemini one was recommended. Merged into `m57-wave-3` in #408, with the full tests run on both items together (5,537 passed).
