---
name: ethuathia-ui-dev
description: >-
  Use when developing, testing, or live-previewing Ethuathia UI changes in a git
  worktree on Windows. Covers Vite dev-server cache restarts under .claude/worktrees/,
  reading RTK-wrapped Vitest JSON reports, and Ethuathia UI layout/token/store checklists.
---

# Ethuathia UI & Worktree Development Runbook

## 1. Worktree Isolation & Live Preview (Windows)
1. Never switch or modify the primary checkout when working on an item branch; run all edits, git commands, checks, and dev servers inside the item worktree.
2. `vite.config.ts` ignores `**/.claude/**`, so Vite HMR does not pick up file edits inside `.claude/worktrees/<slug>`. After edits when the user is testing locally:
   - Kill the previous Vite dev-server daemon.
   - Start a fresh daemon (`npm run dev -- --force`).
   - Probe `http://localhost:1420/` for `200 OK` and remind the user to hard-refresh (`Ctrl+Shift+R`).

## 2. Verifying Targeted Vitest Runs Under RTK
When the RTK hook prints `vitest parser: All parsing tiers failed`, Vitest still writes the full JSON summary to `.vitest/json/output.json`. Verify results explicitly:

```powershell
node -e "const r = require('./.vitest/json/output.json'); console.log({ success: r.success, numFailedTestSuites: r.numFailedTestSuites, numFailedTests: r.numFailedTests, numPassedTests: r.numPassedTests });"
```

## 3. Ethuathia UI Pitfalls Checklist
- **Shared party colors:** Reuse `src/ui/partyColors.ts` (`PARTY_COLORS`, `partyColor`, `partyColorStyle`), `<SlotBadge>`, and `<LogParts>`. Do not add parallel party-hue palettes or extra `span[data-slot][aria-hidden="true"]` nodes inside `ThisRunStats`/`PartyColumn` (checked by `test/ui/partyColors.test.tsx`).
- **CSS token guard (`test/ui/tokens.test.ts`):** Use only tokens from `src/ui/tokens.css` plus whitelisted inline custom properties (`--bar-fraction`, `--swatch`, `--party-color`, `--log-height`, `--row-height`, `--row-gap`, `--columns`). Never hardcode hex colors in CSS modules.
- **Tab scroll reset:** Shared `tabpanel` containers (`src/ui/kit/Tabs.tsx`) must reset `scrollTop`/`scrollLeft` to `0` when the active tab changes; verify with a regression test.
- **Overlay SVG sizing:** Never size an overlay `<svg>` from `container.scrollWidth`/`scrollHeight` (browser default `300×150` inflates the container and creates a stray scrollbar under `overflow-x: auto`). Pass initial `width={0} height={0}`, use `top: 0; left: 0; display: block` + `overflow-y: hidden`, and measure strictly from rendered node `getBoundingClientRect()` bounds.
- **Map banners:** Dock persistent map banners (like first-run tips) in a flex-column strip outside the relative `.viewport` wrapper so `MapCanvas`'s `ResizeObserver` shrinks cleanly instead of overlaying floor tiles.
- **Run-active guards:** Put `isRunActive(useRunStore.getState())` inside the store action (e.g. `simStore.stepOnce()`) and disable the corresponding toolbar button when `!runActive`, so neither hotkeys nor buttons fire on Prepare or while reviewing a finished run (`report !== null`).
- **RunSummary ARIA/text contracts:** Interactive switchers inside `RunSummary` must use `role="tab"` inside `role="tablist"` (never `role="button"`, which breaks button-list assertions).
