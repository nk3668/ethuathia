# Milestones, waves and work items

This guide covers Codex, Claude Code and Antigravity (AGY/Gemini). Follow the
[backlog conventions](README.md) for ownership, status updates and quality gates.
Check the [milestone plan](INDEX.md) first. Preserve existing branch, assignment and
review arrangements. Coordinate handoffs with Nate before taking another agent's
work. Each orchestrator selects its own models.

## Branches

From M6.1 on (Nate, 2026-12-28), a milestone reaches `main` once, at its end.

```
main <- milestone (m61) <- wave or swarm (m61-wave-1, m61-swarm-a) <- item (eth-443)
```

- **The milestone branch** is cut from `main` once the milestone's plan is merged there. It holds the
  current code, backlog and docs until the milestone ends, so read `INDEX.md` from it.
- **Wave and swarm branches** are always cut from the milestone branch and merge back into it, never from
  `main` or from another wave or swarm branch (Nate, 2026-12-29). Item branches are cut from their wave or
  swarm branch and merge back into that.
- **A swarm works like a wave.** Its items merge into the swarm branch, and the swarm branch goes to the
  milestone branch in one PR, with the same check, the same review and the same closing steps.
- **Every wave PR and every swarm PR is peer-reviewed before it merges into the milestone branch** (Nate,
  2026-12-29). See [Wave and swarm PRs](#wave-and-swarm-prs).
- **Milestone to `main`:** one PR, after the milestone's last item, with Nate's go-ahead.
- **Work outside a milestone**, such as an urgent fix, is the only exception: its branch is cut from `main`
  and merges back into `main`, with Nate's go-ahead. Merge `main` into the milestone branch right after.
- Use merge commits at every level, so a reviewed commit stays the same commit all the way up.

## Who checks what

Each check has one owner. **A result belongs to a commit and holds until the code changes**, so nobody
repeats a check on the same code. Whoever needs a result reads the record of it.

| Check | Owner | When |
|---|---|---|
| Criteria met, each with a test that fails without the change | Builder | before handing over |
| Full `npm run check` on the item | Builder | once, on the commit handed over |
| T0 identity check, and the smoke or before/after runs the item asks for | Builder | once, on the same commit, if the change can affect a run |
| Scope: only the files and player-visible changes the spec calls for, and no open question | Orchestrator | on the builder's report and the list of changed files |
| The evidence: the logs name the right commit and show a pass | Orchestrator | same time |
| UI in a real browser, with a clean console | Orchestrator | once, on the finished item |
| Full read of the diff | **One** reader, see below | once, then only what changed since |
| Full `npm run check` on the items together | Orchestrator | once, on the wave or swarm branch, before it goes to the milestone branch |
| Backlog records | Whoever merges | in the item PR |
| Full `npm run check`, a 20-seed run in both dungeons and a short play in the browser | Orchestrator | once, on the milestone branch, before it goes to `main` |

**Who reads the diff** depends on the [peer-review priority](#peer-review-priority):

| Priority | Reader | Others |
|---|---|---|
| High | The peer, from another harness, in the [review of the wave or swarm PR](#wave-and-swarm-prs) | On the item PR, the orchestrator checks scope and evidence only, and doesn't review the diff first |
| High, waived by Nate | A fresh reviewer agent (`eth-reviewer` for Claude) | As above |
| Medium, Low | The orchestrator, who didn't build it | No reviewer agent |

An orchestrator that built the item itself hands a Medium item to a reviewer agent. For a Low one,
reading its own diff again is enough.

**What not to do**
- Reviewers don't run the full suite, simulations or browser checks. They run a single test file, or a
  small probe, to prove or disprove a finding.
- Orchestrators don't rerun a builder's suite or T0 check. The run on the wave branch is the independent
  one. Rerun an item's check only if the log is missing, names another commit, or doesn't fit the diff.
- Nobody reruns anything after a commit that only touches backlog or docs, unless a test reads them.
- Item PRs don't wait for a peer review: it happens once, on the wave or swarm PR. It reads the High items
  in full and how the items work together. It doesn't repeat the orchestrator's full read of the Medium
  and Low ones.
- The milestone PR gets no second code review. Read only the merge conflicts that were
  resolved by hand.

**After review findings:** the builder fixes them, runs the affected test files, then the full check once
on the final commit. T0 is repeated only if the fix can affect a run. The reader looks at the fix, not the
whole diff again, unless the fix changed the approach.

**When the wave check fails,** find the item that caused it and send it back to its builder. If items were
merged with conflicts, run the check right after that merge, so the cause is clear. For a swarm, run it
halfway too.

**The evidence** a builder hands over: the commit, the commands, the test counts, the T0 result and the
path of each log. The orchestrator puts these in the PR body, where the reviewer reads them.

## Waves and context resets

Group each milestone's items into numbered waves of one or two items in
dependency order. Use the agreed wave plan. Record the milestone, branch, wave
number and both item IDs (or the single ID) in each participating item's Log.
Prefer independent items. If one depends on the other, wait for its prerequisite
to merge before starting it.

For M6.1 only, a wave holds up to two items for Claude and one for Codex, and Gemini
builds its swarms with more than two items active (Nate, 2026-12-28). The lanes are in the
[M6.1 plan](DONE.md#m61). For M6.2, Claude and Codex each take up to two items or shared PRs
a wave, and Gemini builds one swarm of four (Nate, 2026-12-30): see the
[M6.2 plan](DONE.md#m62). For M7, Claude and Codex each take up to two items or shared PRs
a wave (Nate, 2027-01-01): see the [M7 plan](INDEX.md#m7).

Work only within your assigned wave. A free slot, blocked item or PR awaiting review
does not bring a later wave forward into the same session. A wave is complete when
every item has passed its checks, merged into the wave branch and reached
`done` in the backlog, the wave PR has been peer-reviewed and merged into the milestone branch, and the
merger has removed each merged item's worktree. The same goes for a swarm.

When the wave closes, move its finished rows and wave history from `INDEX.md` to
[`DONE.md`](DONE.md), so the index holds open work only.

Before closing the wave, save decisions, verification results, deferred checks,
linked follow-ups and PR references in the item Logs. Include the next planned
wave and its IDs, or note that this was the final wave. Verify the merged records
and worktree cleanup. Give Nate a short handoff and **stop for the context reset**.
Leave the next wave unclaimed. Wait until the next session to draft its specs.

When planning a wave, give each item a [peer-review priority](#peer-review-priority)
in the wave plan, with the reason in a few words. Put High items where a peer
reviewer (the other lane or Gemini) will be free to review them, and tell Nate
which items in the wave need a peer most.

In a fresh session, read the wave plan, previous wave's Logs and current index.
Verify the milestone branch and dependencies before starting the requested wave.
If a work item in the next wave depends on one from the previous wave, alert Nate
before starting the subsequent wave.

## Work item lifecycle

1. **Select and claim.** Take items Nate requests directly or eligible items assigned
   to your queue within your assigned wave. Check the shared index, open PRs and active
   branches for existing claims. Record ownership and start the item per the shared workflow.
   Make the claim visible to the other orchestrators before parallel work starts.
2. **Isolate each item.** Keep at most two items active in the wave, including
   specs and revisions. Give each item its own subagent, branch and Git
   worktree based on the wave branch, which is also its PR target. Record the branch and worktree with the claim.
3. **Review the spec with Nate.** The worker reads the item, epic, relevant design pages
   and code, then writes the spec in the item using the outline below. Present it to Nate
   before implementation. Give several options and a reasoned recommendation for each
   open question. Pitch worthwhile thematic additions separately. Create linked `idea`
   items for those Nate wants to pursue. Record approval and decisions in the Log.
4. **Build and verify.** After Nate approves, implement the agreed scope, add tests,
   and run the applicable [gates](README.md#gates) as set out in [Who checks what](#who-checks-what). Bring
   material changes to the approved design back to Nate. The extended 200-seed runs remain on hold.
5. **Open the item PR** against the wave branch. Include the spec, acceptance
   evidence, test results, applicable simulation results and deferred checks. Record
   the PR link, date and `pending-review` status in the item and sync the index in
   the PR.

   **Check your own PR.** Straight after opening it, do the orchestrator's checks in
   [Who checks what](#who-checks-what): scope and evidence, and for a Medium or Low item
   the read of the diff. Look at PR comments too. Send findings back to the builder.
   Record the commit, the findings and the results in the item Log, including when there
   were none.

   **State the peer-review priority.** Recheck the item's planned
   [priority](#peer-review-priority) against the published diff, and raise it if the
   diff touched anything on the High list. Make the level and the criteria it
   meets the first line of the PR body ("**Peer-review priority: High** (it changes
   AI rules)"), and repeat it in the handoff to Nate (Nate, 2026-12-25).

   **The item PR doesn't wait for a peer review.** That happens on the
   [wave or swarm PR](#wave-and-swarm-prs), before anything reaches the milestone branch.
6. **Close each item at merge.** Every item, High ones included, merges into the wave
   branch once its checks are clean. For a High item, note in the Log that its peer review comes with the wave or swarm PR. The merger includes the
   closing updates in the item PR into the wave branch.
   Tick the acceptance criteria, set the ticket and its `INDEX.md` row to `done`,
   update the date and Log with the PR link and verification results, and check off
   the item in its epic. Preserve other items' updates when resolving conflicts.
   For competing save or state bumps, rebase on the PR target and preserve both migrations.
7. **Remove the item's worktree in the same session.** Immediately after each merge,
   verify the closing records on the wave branch, confirm the worktree is clean
   and its commits are on the remote, and follow `CLAUDE.md` §9 for linked dependencies.
   Run `git worktree remove <path>`, then `git worktree prune` and confirm with
   `git worktree list`. Leave active worktrees intact. If cleanup is blocked, report
   the reason before closing the wave.

Complete steps 6 and 7 for each feature as it lands, even while another item in
the wave is open. When the last item is in, open the wave or swarm PR as set out below.

## Wave and swarm PRs

A wave and a swarm each reach the milestone branch in one PR, and both follow these steps (Nate, 2026-12-29).

1. **Open the PR.** Bring the wave or swarm branch up to date with the milestone branch, run the full
   check on it, and open its PR into the milestone branch. List the High items at the top of the PR body,
   with each one's reason, author and item PR, then the check results and any known gaps.
2. **Hand it over for review, and don't merge it yet.** Tell Nate that it is ready and who can review it.
   Nate arranges the review. The reviewer didn't write the items they review: Claude or Gemini reviews
   Codex's, Codex or Gemini reviews Claude's, and Claude or Codex reviews Gemini's. If a wave has items
   from two harnesses, use the third, or let each review the other's.
3. **The review** follows [PR-FINISH.md](PR-FINISH.md) and is posted on the wave or swarm PR. It reads the High items in full,
   checks how the items work together, and spot-checks the rest. A PR with no High items is reviewed too.
4. **Fix findings on the wave or swarm branch**, so they are in before the merge. The item's author fixes
   them, reruns the affected test files, then the full check once on the final commit. The reviewer looks
   at the fix. If the reviewer wrote the fix, another agent looks at it.
5. **Merge once the reviewer approves the current code and the check is clean.** No separate go-ahead is
   needed. Only Nate can waive the review; record the waiver in the PR and the item Logs. If the
   milestone branch moved in the meantime, merge it in and run the check again. The reviewer only needs to
   look at conflicts that were resolved by hand.

The next wave starts once the previous wave's PR has merged, and is cut from the milestone branch as it is
then. A swarm runs beside the waves, and neither holds up the other.

The merge into `main` at the end needs Nate's go-ahead. Show Nate any peer reviews still owed first: these
are the High items that merged under the earlier rule, listed in [INDEX.md](INDEX.md).

## Rules for delegated agents

For any agent an orchestrator hands an item or a review to, in any harness. Claude's
`eth-builder` and `eth-reviewer` (`.claude/agents/`) point here, so change these rules
here and not there. The brief adds what is specific to the item, and wins on scope.

- **Where:** work only in the worktree the brief names, with absolute paths. Leave the
  main checkout and other worktrees alone. Never `git stash`: the stash is shared.
- **Dependencies:** run `npm ci` in a new worktree. Never link `node_modules`.
- **Never run** `npx` or `prettier`. Use the npm scripts, or `node` with the local package.
- **Simulations:** stay within the seed limit in the wave rules of [INDEX.md](INDEX.md),
  for any purpose, including tracing a bug.
- **Private details:** never put anyone's name, email or other personal details in a
  request to an outside service.
- **Scratch files** go in the folder the brief names, outside the repo.
- **Shell:** on Windows, write commit messages and scripts to files (`git commit -F`).
  Backticks and heredocs in a Bash command get executed or mangled.
- **Only what you started:** stop only processes you started yourself.
- **Ask, don't guess:** stop and return a question when the spec is unclear, or when the
  work needs a design choice, a change to AI rules beyond the spec, or a wider scope.
- **Side finds** go in the report with steps to reproduce. Don't fix or file them.
- **A test that times out** while other work is running: rerun that file alone before
  blaming the change, and report both results.
- **Report honestly:** say what was run, with the result, and what was skipped or is uncertain.

## Independent review

Use the [shared PR review and merge workflow](PR-FINISH.md) (or the `pr-finish` skill in `.agents/skills/pr-finish/`) in any harness.
Preserve the reviewer assignments in step 5 and any arrangements agreed with
Nate. If independence is unclear, report findings and hold the merge.

The reviewer's part is set by [Who checks what](#who-checks-what). Compare the diff against
the ticket, approved design and target branch. Check regressions, save compatibility,
determinism and test coverage as applicable. Report findings by severity with file and
line references, reproduction steps and verification gaps. Distinguish blockers from
suggestions and recheck fixes. Review alone does not transfer ownership or authorize merge.

## Peer-review priority

Peer reviewers are scarce (Codex and Gemini have usage limits), so spend their
reviews where a second harness is most likely to catch what the author missed.
An item takes the highest level any of its changes meets.

- **High: a peer reads it in full in the [wave or swarm PR](#wave-and-swarm-prs), or Nate waives it.**
  It doesn't hold up the item PR. Tell Nate when a PR is High and why. It changes simulation determinism or
  RNG streams; save or profile formats (`STATE_VERSION`, migrations); AI rules,
  pathing or movement costs; a shared engine or type that later items build on
  (generation pipeline, encounters, ability engine); hidden state that could
  leak (Codex, snapshots, events, log lines); currency, rewards or other economy
  values; or the expected values of existing tests.
- **Medium: no peer review of its own, and no go-ahead** (Nate, 2026-12-25). The wave or swarm review
  spot-checks it. It adds content with new mechanics on
  an existing engine (a status, ability, mini-boss or contract), UI that reads
  new simulation data, or tooling whose reports later items rely on.
  Merge it into the wave or swarm branch once its checks are clean ([Who checks what](#who-checks-what)).
- **Low: the same as Medium.** Data-only content on
  existing steps with an identical T0 check, docs and backlog changes,
  test-only changes, and UI changes that read no new data.

Only Nate can waive the review of a High item. Record the waiver in the item's Log.
If the finished diff meets a High criterion, the item is High whatever the plan said.

## Spec outline

Summarize player-visible behavior, scope, edge cases, affected systems, save impact and tests.
For each open decision, give several options and recommend one with reasons.
List optional thematic ideas separately. Record Nate's decisions and approval in the Log.
