import { first } from 'lodash-es';
import { chmod, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DeleteResult, SessionList } from '@atrio/core';
import { createApp } from '../src/app';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const line = (type: string, content: string | object[], n: number) =>
  JSON.stringify({
    type,
    uuid: `u${n}`,
    timestamp: `2026-01-01T10:0${n}:00.000Z`,
    cwd: '/tmp/proj',
    message: { id: `m${n}`, role: type, model: 'claude-sonnet-5-6', content, usage: { input_tokens: 1, output_tokens: 1 } },
  });

let home = '';
const sessionPath = (n: number) => join(home, '.claude/projects/-tmp-proj', `${id(n)}.jsonl`);
const writeSession = (n: number, texts: string[]) =>
  writeFile(
    sessionPath(n),
    texts
      .map((text, i) => (i % 2 ? line('assistant', [{ type: 'text', text }], i) : line('user', text, i)))
      .join('\n') + '\n',
  );

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'atrio-server-'));
  await mkdir(join(home, '.claude/projects/-tmp-proj'), { recursive: true });
  await writeSession(1, ['Fix the login', 'Done', 'and the word pineapple', 'ok']);
  await writeSession(2, ['Something else', 'sure']);
  await writeSession(3, ['no reply']);
});
afterEach(() => rm(home, { recursive: true, force: true }));

const app = () =>
  createApp({ home, dataDir: join(home, '.atrio'), key: 'k', port: 4317, isAlive: () => false, run: async () => 'Summary.' });

const call = (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
  app().request(path, {
    method: init.method ?? 'GET',
    headers: { host: '127.0.0.1:4317', 'x-atrio-key': 'k', 'content-type': 'application/json', ...init.headers },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

const list = async (query = '') => (await (await call(`/api/sessions${query}`)).json()) as SessionList;

describe('security', () => {
  it('rejects a missing or stale key', async () => {
    const response = await call('/api/sessions', { headers: { 'x-atrio-key': 'old' } });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: 'stale_key' });
  });

  it.each<Record<string, string>>([{ host: 'evil.test' }, { host: '127.0.0.1:1' }, { origin: 'http://evil.test' }, { origin: 'null' }])(
    'rejects a foreign %o',
    async (headers) => {
      expect((await call('/api/sessions', { headers })).status).toBe(403);
    },
  );

  it('rejects an invalid session id', async () => {
    expect((await call('/api/sessions/claude/abc')).status).toBe(400);
    const body = { keys: [{ accountId: 'claude', sessionId: '../..' }] };
    expect((await call('/api/sessions/delete', { method: 'POST', body })).status).toBe(400);
  });
});

describe('api', () => {
  it('lists sessions hiding the empty ones, with totals and facets', async () => {
    const result = await list();
    expect(result.sessions).toHaveLength(2);
    expect(result.hiddenEmpty).toBe(1);
    expect(result.totals.count).toBe(2);
    expect(result.facets.projects).toEqual(['/tmp/proj']);
    expect((await list('?empty=true')).sessions).toHaveLength(1);
  });

  it('finds a term from the middle of a conversation and returns the excerpt', async () => {
    const result = await list('?q=PINEAPPLE');
    expect(result.sessions.map((s) => s.sessionId)).toEqual([id(1)]);
    expect(first(result.sessions)?.snippet).toMatchObject({ itemId: 'u2', match: 'pineapple' });
  });

  it('deletes the others when one of a batch fails', async () => {
    const keys = [1, 9, 2].map((n) => ({ accountId: 'claude', sessionId: id(n) }));
    const response = await call('/api/sessions/delete', { method: 'POST', body: { keys } });

    const results = (await response.json()) as DeleteResult[];
    expect(results.map((r) => r.ok)).toEqual([true, false, true]);
    expect(results[1]?.error).toContain('não encontrada');
    expect((await list()).sessions).toEqual([]);
  });

  it('refuses to delete a session with responses when only empty ones were meant', async () => {
    const keys = [1, 3].map((n) => ({ accountId: 'claude', sessionId: id(n) }));
    const response = await call('/api/sessions/delete', { method: 'POST', body: { keys, onlyEmpty: true } });

    expect(((await response.json()) as DeleteResult[]).map((r) => r.ok)).toEqual([false, true]);
    expect((await list()).sessions).toHaveLength(2);
  });

  it('names the accounts it could not read and keeps their summaries', async () => {
    await call(`/api/sessions/claude/${id(1)}/summary`, { method: 'POST' });
    const projects = join(home, '.claude/projects');
    await chmod(projects, 0o000);
    expect((await list()).unreadableAccounts).toEqual(['Padrão']);
    await chmod(projects, 0o700);
    expect((await list('?summarized=true')).sessions).toHaveLength(1);
  });

  it('renames, summarizes and serves the conversation', async () => {
    const path = `/api/sessions/claude/${id(1)}`;
    expect((await call(path, { method: 'PATCH', body: { title: 'Renamed' } })).status).toBe(200);
    expect((await call(`${path}/summary`, { method: 'POST' })).status).toBe(200);

    expect(await (await call(path)).json()).toMatchObject({ title: 'Renamed', summary: { text: 'Summary.', outdated: false } });
    expect((await list('?q=summary')).sessions).toHaveLength(1);
    expect((await list('?summarized=true')).sessions).toHaveLength(1);
    expect(await (await call(`${path}/conversation`)).json()).toHaveLength(4);
  });

  it('renames accounts and adds folders that hold projects under the typed name', async () => {
    await mkdir(join(home, 'other/projects'), { recursive: true });
    const add = (dir: string, name?: string) => call('/api/accounts', { method: 'POST', body: { dir, name } });
    await call('/api/accounts/claude', { method: 'PATCH', body: { name: 'Home' } });

    expect((await add('~/other', 'Side projects')).status).toBe(200);
    expect((await add(join(home, 'nope'), 'Nope')).status).toBe(400);
    expect((await add(join(home, 'other'))).status).toBe(400);
    expect((await add(join(home, 'other'), '  ')).status).toBe(400);
    expect((await add(join(home, '.claude'), 'Again')).status).toBe(400);

    const accounts = (await (await call('/api/accounts')).json()) as { name: string }[];
    expect(accounts.map((a) => a.name)).toEqual(['Home', 'Side projects']);
  });

  it('unlinks an added folder without touching its files', async () => {
    const projects = (folder: string) => join(home, folder, 'projects');
    await mkdir(projects('first/.claude-work'), { recursive: true });
    await mkdir(projects('second/.claude-work'), { recursive: true });
    const add = (dir: string, name: string) => call('/api/accounts', { method: 'POST', body: { dir, name } });
    await add('~/first/.claude-work', 'First');
    await add('~/second/.claude-work', 'Second');

    expect((await call('/api/accounts/claude-work', { method: 'DELETE' })).status).toBe(200);

    const accounts = (await (await call('/api/accounts')).json()) as { id: string; name: string }[];
    expect(accounts.map(({ id, name }) => [id, name])).toEqual([
      ['claude', 'Padrão'],
      ['claude-work', 'Second'],
    ]);
    expect((await stat(projects('first/.claude-work'))).isDirectory()).toBe(true);
    expect((await call('/api/accounts/claude', { method: 'DELETE' })).status).toBe(400);
    expect((await call('/api/accounts/nope', { method: 'DELETE' })).status).toBe(404);
  });

  it('searches and lists by the folders a session went through', async () => {
    const repo = join(home, 'shop');
    await mkdir(join(repo, '.git'), { recursive: true });
    await writeFile(join(repo, '.git/HEAD'), 'ref: refs/heads/feat/import\n');
    await writeFile(sessionPath(2), line('user', 'hello', 0).replace('/tmp/proj', repo) + '\n' + line('assistant', [{ type: 'text', text: 'hi' }], 1) + '\n');

    const response = await app().request('http://127.0.0.1:4317/api/sessions?q=feat%2Fimport', {
      headers: { host: '127.0.0.1:4317', 'x-atrio-key': 'k' },
    });
    const list = (await response.json()) as SessionList;

    expect(list.sessions.map((session) => session.sessionId)).toEqual([id(2)]);
    expect(list.facets.branches).toContain('feat/import');
  });
});
