---
id: ETH-234
title: "Keep agent worktrees out of Vitest and the dev-server watcher"
type: chore
status: done
priority: P3
milestone: M5
epic: project-setup
size: S
depends_on: []
created: 2026-12-08
updated: 2026-12-08
---

## Summary
Vitest and the Vite dev server ignore agent worktrees under `.claude/`, which are full repo copies with their own `test/` folder and `node_modules`.

## Why
A worktree's test files should not be collected by the test runner, and its files should not be watched by the dev server. See `CLAUDE.md` §9 (Commands).

## Acceptance criteria
- [x] `vite.config.ts` excludes `.claude/**` from Vitest (`exclude: [...configDefaults.exclude, '.claude/**']`).
- [x] `server.watch.ignored` covers `**/.claude/**`.
- [x] A probe test placed under `.claude/worktrees/probe/test/` is not listed by `npx vitest list --filesOnly`.

## Notes
The existing `include` is `test/**/*.test.{ts,tsx}`, which is anchored at the project root.

## Log
- 2026-12-08: Created. Approved by Nate on 2026-12-08.
- 2026-12-08: Done. A probe test at `.claude/worktrees/probe/test/probe.test.ts` was not listed before the change either (228 files listed both before and after), because `include` is root-anchored. So worktree tests were not being picked up through `include`. The exclude and the watcher ignore are a safeguard, and the watcher ignore is the part that stops the dev server from watching worktrees.
