# Atrio

Local web app that brings together the Claude Code sessions of the accounts on this machine: how much each one cost and lasted, what was done, and rename, delete or resume them. The interface is in Brazilian Portuguese.

![Home screen with totals, the last 7 days, open sessions and the session list](docs/screenshots/home.png)

*Titles, folders, branches, conversations and emails in the screenshots are replaced with placeholders and blurred.*

## Requirements

- macOS
- [nvm](https://github.com/nvm-sh/nvm) with Node 24 (`nvm install 24`)
- [Claude Code](https://claude.com/claude-code) installed, with sessions on disk

## Run

```sh
git clone git@github.com:matheusadami/atrio.git
cd atrio
npm start
```

The script (`scripts/start.sh`) switches to the Node version in `.nvmrc`, installs dependencies, builds and starts the server. Open http://127.0.0.1:4317. To stop, press `Ctrl+C`.

Change the port with `ATRIO_PORT`. Atrio keeps its data in `~/.atrio/`.

After a restart, reload the page: the server creates a new access key on each start.

## Use

### 1. Link your accounts

Atrio reads `~/.claude` by default, shown as **Padrão**. If you keep other Claude Code folders (for example with `CLAUDE_CONFIG_DIR`), open **Gerenciar contas** (the people icon), choose **Adicionar pasta** and fill in the folder path and a name. The folder must contain a `projects/` subfolder.

In the same screen you can rename any account, or remove an added one. Removing only unlinks the folder: no file is deleted.

![Accounts screen](docs/screenshots/accounts.png)

### 2. Find a session

- **Search** looks at titles, summaries, projects, branches, IDs and conversation text. Use quotes for an exact phrase.
- **Filters:** account, project, branch, model, period, cost, duration, open, with summary, with PR and empty.
- **Sorting:** most recent, cost, tokens or time.
- Click a bar in the 7-day chart to see only that day.
- Press `⌘K` (or `Ctrl+K`) to open a session by name.

Sessions with no reply from Claude are hidden; the footer shows them and lets you delete them all at once.

### 3. Open a session

Click a session to see its summary, the full conversation (read-only) and its numbers. The browser's back button returns to the list.

![Session detail with summary, conversation and numbers](docs/screenshots/detail.png)

- **Gerar resumo** asks your Claude Code for a summary, using the account that owns the session. It spends that account's quota, and it is the only action that sends content off your machine.
- **Copiar comando** copies the command that resumes the session in a terminal, with the right folder and account. **Copiar ID** copies just the ID.
- **Renomear** changes the title, also in `claude --resume`.
- **Apagar** permanently deletes the session after a confirmation that lists what goes and what stays. There is no trash. To delete several, tick them in the list.

An open session cannot be renamed or deleted.

The value shown is the **equivalent cost in API**: subscription accounts do not pay per session. **Estimado** marks values Atrio calculated from tokens.

![Session detail in the dark theme](docs/screenshots/detail-dark.png)

## Verify

```sh
corepack pnpm turbo run lint typecheck test
corepack pnpm e2e
```

The end-to-end test needs the browser: `corepack pnpm --filter @atrio/e2e exec playwright install chromium`.

## Documents

- [docs/PRD.md](docs/PRD.md): requirements and decisions
- [PRODUCT.md](PRODUCT.md): who it is for and why
- [DESIGN.md](DESIGN.md): visual system
- [CLAUDE.md](CLAUDE.md) and [.claude/rules/](.claude/rules): how to work on the code

## License

[MIT](LICENSE)
