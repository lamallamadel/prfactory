# Repository Guidelines

## Project Structure & Module Organization
This repository is a `pnpm` monorepo.
- `services/*`: backend services (for example `orchestrator`, `control-plane`, `worker`, adapters).
- `apps/ui`: Next.js dashboard UI.
- `apps/cli`: CLI entrypoint (`tsx`-based).
- `packages/*`: shared contracts and templates.
- `schemas/*`: tool schemas, intent examples, and zone policy templates.
- `docs/*`: product specs, API docs, ops runbooks.
- `infra/docker-compose.yml`: local infrastructure dependencies.

Keep new code inside the matching workspace package and avoid cross-service imports that bypass published package boundaries.

## Build, Test, and Development Commands
- `pnpm i`: install all workspace dependencies.
- `pnpm dev`: start core services and UI concurrently for local development.
- `pnpm ui`: run only the Next.js app on port `3000`.
- `pnpm --filter @prf/control-plane dev`: run one service in watch mode (replace filter as needed).
- `pnpm build`: build all workspaces recursively.
- `pnpm lint`: run ESLint across the repo.
- `pnpm test`: run Vitest test suite.
- `docker compose -f infra/docker-compose.yml up -d`: start optional local infra (for DB/queue flows).

## Coding Style & Naming Conventions
- Language: TypeScript (ESM/NodeNext, `strict` mode via `tsconfig.base.json`).
- Indentation: 2 spaces; UTF-8; LF endings (`.editorconfig`).
- Linting: ESLint (`no-unused-vars` warns; prefix intentionally unused args with `_`).
- Prefer small, testable functions and typed interfaces at service boundaries.
- File naming: follow existing local style (`kebab-case` and `snake_case` both exist); keep names consistent within each directory.

## Testing Guidelines
Use Vitest for unit/integration tests.
- Test files: `*.test.ts` near source files or under a local `__tests__/` folder.
- Mock external systems (VCS, DB, queue, HTTP) through adapters, not raw calls.
- Run `pnpm test` before opening a PR; add tests for new logic and bug fixes.

## Commit & Pull Request Guidelines
This workspace snapshot does not include `.git` history, so no commit pattern can be inferred locally. Use clear, imperative commit subjects (or Conventional Commits, e.g. `feat(control-plane): add quota guard`).

PRs should include:
- what changed and why,
- impacted services/apps,
- test evidence (`pnpm lint`, `pnpm test`, relevant manual checks),
- screenshots for UI changes,
- linked issue/ticket when applicable.

## Security & Configuration Tips
- Start from `.env.example`; do not commit secrets.
- Do not add raw shell-execution tools.
- For every new tool: add schema in `schemas/tools/`, update zone policy templates, and add audit logging (per `CONTRIBUTING.md`).
