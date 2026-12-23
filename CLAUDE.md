# Atrio

Local web app that brings together the Claude Code sessions of the accounts on this machine. Requirements in `docs/PRD.md`, product in `PRODUCT.md`, visual design in `DESIGN.md`.

## Structure

- `apps/web`: React, Vite, Tailwind
- `apps/server`: Hono; serves the API and the web build
- `apps/e2e`: Playwright over a fake HOME
- `packages/core`: Zod schemas and shared logic
- `packages/claude-code`: the only place that reads and changes Claude Code folders
- `packages/config`: ESLint and TypeScript

## Commands

`npm start` works with any active Node. The others need Node 24 (`nvm use`):

```sh
npm start                                        # app at http://127.0.0.1:4317
corepack pnpm turbo run lint typecheck test      # lint, types and tests
corepack pnpm e2e                                # end to end
```

## Invariants

- The app never reads, stores or transmits login tokens. Only email and organization come out of `.claude.json`.
- Deletion never leaves the account folder and never reports success if anything is left behind.
- The content of one account is never processed with another account's login.
- Tests never touch the real folders.
- The service listens only on `127.0.0.1`.

Code, testing and workflow rules are in `.claude/rules/`.
