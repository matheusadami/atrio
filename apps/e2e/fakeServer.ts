import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { isEqual } from 'lodash-es';
import { createApp } from '@atrio/server';

/** Servidor de verdade sobre um HOME falso, com o resumo simulado. */
const home = await mkdtemp(join(tmpdir(), 'atrio-e2e-'));
const project = join(home, 'app');
await mkdir(join(project, '.git'), { recursive: true });
await writeFile(join(project, '.git/HEAD'), 'ref: refs/heads/feat/e2e\n');

async function writeSession(account: string, n: number, title: string, texts: string[]) {
  const dir = join(home, account, 'projects/-app');
  await mkdir(dir, { recursive: true });
  const lines = texts.map((text, i) => {
    const role = i % 2 ? 'assistant' : 'user';
    return {
      type: role,
      uuid: `${n}-${i}`,
      timestamp: new Date(Date.UTC(2026, 11, n, 12, i)).toISOString(),
      cwd: project,
      gitBranch: 'main',
      message: {
        id: `m${n}-${i}`,
        role,
        model: 'claude-opus-5-6',
        content: isEqual(role, 'user') ? text : [{ type: 'text', text }],
        usage: { input_tokens: 4000 * n, output_tokens: 900 * n },
      },
    };
  });
  const pr = { type: 'pr-link', prUrl: `https://github.com/example/app/pull/${n}`, prNumber: n, prRepository: 'example/app' };
  const all = [...lines, pr, { type: 'ai-title', aiTitle: title }];
  await writeFile(
    join(dir, `00000000-0000-4000-8000-00000000000${n}.jsonl`),
    all.map((line) => `${JSON.stringify(line)}\n`).join(''),
  );
}

await writeSession('.claude', 1, 'Fix login', [
  'Login fails when the session expires',
  'Let me check the flow.\n\n```ts\nconst token = await refresh();\n```',
  'the error mentions pineapple',
  'Found it and fixed it.',
]);
await writeSession('.claude-work', 2, 'Migrate database', ['Migrate the database to the new version', 'Migration finished.']);
await writeSession('.claude', 3, 'No reply', ['hi']);

const app = createApp({
  home,
  port: 4399,
  dataDir: join(home, '.atrio'),
  key: 'e2e',
  webDir: fileURLToPath(new URL('../web/dist', import.meta.url)),
  run: async () => 'Pedido\n- Fix the login.\n\nPendente\n- Nothing is pending.',
  isAlive: () => false,
});
serve({ fetch: app.fetch, port: 4399, hostname: '127.0.0.1' });
