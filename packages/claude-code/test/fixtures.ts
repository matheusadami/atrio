import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isString } from 'lodash-es';
import { afterEach } from 'vitest';
import type { Account } from '@atrio/core';

const created: string[] = [];

afterEach(async () => {
  await Promise.all(created.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

export async function makeHome(): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), 'atrio-test-'));
  created.push(home);
  return home;
}

export async function write(path: string, content: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, isString(content) ? content : JSON.stringify(content));
}

export async function makeAccount(home: string, folder = '.claude-a'): Promise<Account> {
  const configDir = join(home, folder);
  await mkdir(join(configDir, 'projects'), { recursive: true });
  return { id: folder.slice(1), name: folder, configDir, isDefault: false };
}

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const transcriptPath = (account: Account, sessionId: string, project = '-tmp-proj'): string =>
  join(account.configDir, 'projects', project, `${sessionId}.jsonl`);

export const jsonl = (lines: unknown[]): string => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

export async function writeSession(account: Account, sessionId: string, lines: unknown[]): Promise<string> {
  const path = transcriptPath(account, sessionId);
  await write(path, jsonl(lines));
  return path;
}

export const at = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();

let counter = 0;
const base = (minute: number) => ({
  uuid: `line-${(counter += 1)}`,
  timestamp: at(minute),
  cwd: '/tmp/proj',
  gitBranch: 'main',
  version: '2.1.356',
  isSidechain: false,
});

export const userLine = (content: unknown, minute = 0, extra: object = {}) => ({
  ...base(minute),
  type: 'user',
  message: { role: 'user', content },
  ...extra,
});

export const assistantLine = (
  id: string,
  content: unknown[],
  minute = 1,
  usage: object = { input_tokens: 10, output_tokens: 20 },
  extra: object = {},
) => ({
  ...base(minute),
  type: 'assistant',
  message: { id, role: 'assistant', model: 'claude-sonnet-5-6', content, usage },
  ...extra,
});

export const textBlock = (text: string) => ({ type: 'text', text });

export const costState = (totalCostUSD: number, extra: object = {}) => ({
  type: 'cost-state',
  totalCostUSD,
  totalLinesAdded: 3,
  totalLinesRemoved: 1,
  modelUsage: {},
  ...extra,
});
