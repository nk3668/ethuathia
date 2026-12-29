# Milestones, waves and work items

This guide covers Codex, Claude Code and Antigravity (AGY/Gemini). Follow the
[backlog conventions](README.md) for ownership, status updates and quality gates.
Check the [milestone plan](INDEX.md) first. Preserve existing branch, assignment and
review arrangements. Coordinate handoffs with Nate before taking another agent's
work. Each orchestrator selects its own models.

## Waves and context resets

Group each milestone's items into numbered waves of one or two items in
dependency order. Use the agreed wave plan. Record the milestone, branch, wave
number and both item IDs (or the single ID) in each participating item's Log.
Prefer independent items. If one depends on the other, wait for its prerequisite
to merge before starting it.

For M6.1 only, a wave holds up to two items for Claude and one for Codex, and Gemini
builds its swarms with more than two items active (Nate, 2026-12-28). The lanes are in the
[M6.1 plan](INDEX.md).

Work only within your assigned wave. A free slot, blocked item or PR awaiting review
does not bring a later wave forward into the same session. A wave is complete when
every item has passed review, merged into the agreed integration branch and reached
`done` in the backlog, and the merger has removed each merged item's worktree.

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
   worktree based on the milestone branch. If the plan names a wave branch, use it
   as the item base and PR target instead. Record the branch and worktree with the claim.
3. **Review the spec with Nate.** The worker reads the item, epic, relevant design pages
   and code, then writes the spec in the item using the outline below. Present it to Nate
   before implementation. Give several options and a reasoned recommendation for each
   open question. Pitch worthwhile thematic additions separately. Create linked `idea`
   items for those Nate wants to pursue. Record approval and decisions in the Log.
4. **Build and verify.** After Nate approves, implement the agreed scope, add tests,
   review the diff against every criterion and run the applicable [gates](README.md#gates). Bring
   material changes to the approved design back to Nate. Run `npm run check` and
   applicable short simulation checks. The extended 200-seed runs remain on hold.
5. **Open the item PR** against the agreed integration branch. Include the spec, acceptance
   evidence, test results, applicable simulation results and deferred checks. Record
   the PR link, date and `pending-review` status in the item and sync the index in
   the PR.

   **Review your own PR immediately after opening it.** Without waiting for Nate
   to ask, read the published diff against the PR's target branch and check it
   against the approved spec and acceptance criteria. Check PR comments and CI
   results too. Fix findings within scope, add regression tests where applicable,
   rerun affected gates and push the fixes to the same branch. Recheck the updated
   PR and repeat until no actionable findings remain. Record the reviewed commit,
   findings and verification in the item Log, including when no issues were found.

   **State the peer-review priority.** Recheck the item's planned
   [priority](#peer-review-priority) against the published diff, and raise it if the
   diff touched anything on the High list. Make the level and the criteria it
   meets the first line of the PR body ("**Peer-review priority: High** (it changes
   AI rules)"), and repeat it in the handoff to Nate (Nate, 2026-12-25).

   **Hand off for independent review.** Summarize the self-review and any remaining
   questions for Nate, who arranges independent review. Claude or Gemini reviews
   Codex PRs. Codex can review Claude and Gemini PRs. Address reviewer feedback
   on the same branch, rerun affected gates and summarize resolutions for the reviewer.
6. **Close each item at merge.** After independent approval, the merger includes the
   closing updates in the feature PR into the agreed integration branch (`m54` for M5.4).
   Tick the acceptance criteria, set the ticket and its `INDEX.md` row to `done`,
   update the date and Log with the PR link and verification results, and check off
   the item in its epic. Preserve other items' updates when resolving conflicts.
   For competing save or state bumps, rebase on the PR target and preserve both migrations.
7. **Remove the item's worktree in the same session.** Immediately after each merge,
   verify the closing records on the integration branch, confirm the worktree is clean
   and its commits are on the remote, and follow `CLAUDE.md` §9 for linked dependencies.
   Run `git worktree remove <path>`, then `git worktree prune` and confirm with
   `git worktree list`. Leave active worktrees intact. If cleanup is blocked, report
   the reason before closing the wave.

Complete steps 6 and 7 for each feature as it lands, even while another item in
the wave is open. Coordinate the separate merge into `main` once the milestone is complete.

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

Compare the diff against
the ticket, approved design and target branch. Check regressions, save compatibility,
determinism and test coverage as applicable. Report findings by severity with file and
line references, reproduction steps and verification gaps. Distinguish blockers from
suggestions and recheck fixes. Review alone does not transfer ownership or authorize merge.

## Peer-review priority

Peer reviewers are scarce (Codex and Gemini have usage limits), so spend their
reviews where a second harness is most likely to catch what the author missed.
An item takes the highest level any of its changes meets.

- **High: a peer reviews before merge, or Nate waives it.** Tell Nate when a PR is
  High and why. It then waits for Nate's go-ahead. It changes simulation determinism or
  RNG streams; save or profile formats (`STATE_VERSION`, migrations); AI rules,
  pathing or movement costs; a shared engine or type that later items build on
  (generation pipeline, encounters, ability engine); hidden state that could
  leak (Codex, snapshots, events, log lines); currency, rewards or other economy
  values; or the expected values of existing tests.
- **Medium: no peer review or go-ahead needed** (Nate, 2026-12-25). It adds content with new mechanics on
  an existing engine (a status, ability, mini-boss or contract), UI that reads
  new simulation data, or tooling whose reports later items rely on.
  Merge it once the gates pass and the self-review is clean.
- **Low: the same as Medium.** Data-only content on
  existing steps with an identical T0 check, docs and backlog changes,
  test-only changes, and UI changes that read no new data.

Only Nate can waive the review of a High item. Record the waiver in the item's Log.
If the finished diff meets a High criterion, the item is High whatever the plan said.

## Spec outline

Summarize player-visible behavior, scope, edge cases, affected systems, save impact and tests.
For each open decision, give several options and recommend one with reasons.
List optional thematic ideas separately. Record Nate's decisions and approval in the Log.
