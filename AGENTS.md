# Ethuathia Agent Guidelines

Read `CLAUDE.md` at the repository root before starting non-trivial work for project architecture, conventions, commands (`npm run check`, `npm run sim`), offline-only constraints, backlog rules, and worktree cleanup rules. The full game design and roadmap are in `docs/GAME-DESIGN.md`.

- **Offline only:** no network calls, CDN links, or remote assets in app code.
- **Formatting:** do not run `npx prettier --write`; ESLint (`npm run lint`) is the gate, and line endings stay LF.
- **Sim purity:** keep `src/sim/` pure TypeScript with no DOM access and deterministic seeded RNG (`Rng`, never `Math.random()`).
- **Clean-room:** Roguathia is LGPL-3.0; never copy its code, names, lore or text. Use our own names.
- **Verification:** run `npm run check` (typecheck, lint, test) before finishing a change.
- **Saves & upgrades:** bump a slice's `version` and add a migration in `src/meta/slices/` whenever its stored shape changes (including optional fields). New Town upgrade prerequisites must gate rank 1 only so existing saves can finish owned upgrades.
- **Sim display parity & secrecy:** display helpers in `src/sim/` must gate on `isItemIdentified`/`isInstanceTypeKnown`, never emit firm verdicts over unidentified gear or special-effect triggers, label only `blessing === 'cursed'` as cursed, and match real action constraints (e.g. two-handed weapons blocking off-hand gear).
- **Docs & file size:** update `docs/GAME-DESIGN.md`, `docs/VISUAL-DESIGN.md`, and `docs/DIFFICULTY_PHILOSOPHY.md` in the same PR when mechanics or UI trees change. Split pure helpers out before `.ts`/`.tsx` files approach the 600-line ESLint cap.
- **Checks and branches:** `backlog/WORKFLOW.md` says [who checks what](backlog/WORKFLOW.md#who-checks-what), so no agent repeats another's run, and how item, wave and milestone [branches](backlog/WORKFLOW.md#branches) reach `main`.
- **PR reviews:** use the [shared PR workflow](backlog/PR-FINISH.md) (packaged as the `pr-finish` skill in `.agents/skills/pr-finish/`) across all harnesses for reviews, feedback, merges and worktree cleanup.
- **Shared branches & worktree previews:** pull (`git fetch` + `git merge --ff-only`) before editing a shared PR branch. When live-previewing edits inside `.claude/worktrees/`, restart `npm run dev -- --force` after changes (`vite.config.ts` ignores `**/.claude/**`) and remind the user to hard-refresh (`Ctrl+Shift+R`).
- **Codex only:** follow [the Codex workflow](backlog/CODEX.md) for feature assignments and cross-agent PR reviews. Use at most two concurrent item workers, each in a separate worktree. Wait for Nate's spec approval before implementation. Item PRs merge into their wave or swarm branch without a peer review. Every wave and swarm PR gets one, or Nate's waiver, before it merges into the milestone branch. The extended 200-seed runs are on hold.
