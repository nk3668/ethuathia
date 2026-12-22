# Ethuathia Agent Guidelines

Read `CLAUDE.md` at the repository root before starting non-trivial work for project architecture, conventions, commands (`npm run check`, `npm run sim`), offline-only constraints, backlog rules, and worktree cleanup rules. The full game design and roadmap are in `docs/GAME-DESIGN.md`.

- **Offline only:** no network calls, CDN links, or remote assets in app code.
- **Formatting:** do not run `npx prettier --write`; ESLint (`npm run lint`) is the gate, and line endings stay LF.
- **Sim purity:** keep `src/sim/` pure TypeScript with no DOM access and deterministic seeded RNG (`Rng`, never `Math.random()`).
- **Clean-room:** Roguathia is LGPL-3.0; never copy its code, names, lore or text. Use our own names.
- **Verification:** run `npm run check` (typecheck, lint, test) before finishing a change.
- **PR reviews:** use the [shared PR workflow](backlog/PR-FINISH.md) (packaged as the `pr-finish` skill in `.agents/skills/pr-finish/`) across all harnesses for reviews, feedback, merges and worktree cleanup.
- **Codex only:** follow [the Codex workflow](backlog/CODEX.md) for feature assignments and cross-agent PR reviews. Use at most two concurrent item workers, each in a separate worktree. Wait for Nate's spec approval before implementation and independent review before merge. The extended 200-seed runs are on hold.
