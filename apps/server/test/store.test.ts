import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Session } from '@atrio/core';
import { createStore } from '../src/store';

let dir = '';
const makeStore = async () => {
  dir = await mkdtemp(join(tmpdir(), 'atrio-store-'));
  return createStore(join(dir, 'data'));
};
afterEach(() => rm(dir, { recursive: true, force: true }));

const key = { accountId: 'a', sessionId: '00000000-0000-4000-8000-000000000001' };
const session = (lastActivityAt: string): Session => ({
  ...key,
  title: 't',
  titleSource: 'ai',
  projectExists: true,
  folders: [],
  prs: [],
  models: [],
  cost: { estimated: false },
  isOpen: false,
  isEmpty: false,
  unreadable: false,
  lastActivityAt,
});

describe('store', () => {
  it('persists summaries and marks them outdated once the session moves on', async () => {
    const store = await makeStore();
    await store.saveSummary(key, 'done', '2026-01-01');

    const reopened = createStore(join(dir, 'data'));
    const summaryOf = await reopened.summaryLookup();

    expect(summaryOf(session('2026-01-01'))).toEqual({ text: 'done', outdated: false });
    expect(summaryOf(session('2026-01-02'))).toEqual({ text: 'done', outdated: true });
  });

  it('drops orphan summaries only for accounts that could be read', async () => {
    const store = await makeStore();
    await store.saveSummary(key, 'x', '1');
    await store.saveSummary({ ...key, accountId: 'b' }, 'y', '1');

    await store.pruneSummaries(['a'], []);

    const saved = await readFile(join(dir, 'data/summaries.json'), 'utf8');
    expect(Object.keys(JSON.parse(saved))).toEqual([`b/${key.sessionId}`]);
  });

  it('keeps account names and extra folders, without losing concurrent writes', async () => {
    const store = await makeStore();
    await Promise.all([store.renameAccount('a', 'Home'), store.addAccount('/x', 'x', 'Work'), store.addAccount('/x', 'x', 'Work')]);

    expect(await createStore(join(dir, 'data')).settings()).toEqual({ names: { a: 'Home', x: 'Work' }, extraDirs: ['/x'] });
  });
});
