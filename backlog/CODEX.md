# Codex instructions

Follow the [shared wave workflow](WORKFLOW.md) for assignments and PR reviews.
Pick up items assigned to `codex` or requested directly by Nate. Base Codex items on the
wave branch and target it, as in [Branches](WORKFLOW.md#branches), unless Nate agrees otherwise.

Use `$pr-finish #123` for the [PR review and merge workflow](PR-FINISH.md).
Append `review only` for private findings or `post feedback only` to leave the PR open.

After opening a PR, do the orchestrator's checks in [Who checks what](WORKFLOW.md#who-checks-what)
and push any fixes before handing it off to Nate. Items merge into the wave branch
once their checks are clean. High items get their peer review, or Nate's waiver, on the wave PR into
the milestone branch, which then waits for Nate's go-ahead.

Request GPT-6.1 Terra for straightforward items and GPT-6.2 Sol for more complex
work. If unavailable, agree on a substitute with Nate before dispatch. These model
preferences apply only to Codex.
