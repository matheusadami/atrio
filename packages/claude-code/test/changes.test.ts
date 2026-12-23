import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, readlink, symlink } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { first, isEqual } from 'lodash-es';
import { describe, expect, it } from 'vitest';
import {
  deleteSessionIn,
  OutsideAccountError,
  readSessions,
  renameSessionIn,
  SessionNotFoundError,
  SessionOpenError,
} from '../src';
import { assistantLine, makeAccount, makeHome, textBlock, userLine, uuid, write, writeSession } from './fixtures';

const id = uuid(1);
const otherId = '11111111-0000-4000-8000-000000000002';
const conversation = [userLine('hi'), assistantLine('m1', [textBlock('a')])];

async function makeAccountWithSession(home?: string, folder = '.claude-a') {
  const account = await makeAccount(home ?? (await makeHome()), folder);
  const path = await writeSession(account, id, conversation);
  return { account, path, at: (...parts: string[]) => join(account.configDir, ...parts) };
}

async function addRelatedData(at: (...parts: string[]) => string, sessionId: string) {
  await write(at('projects/-tmp-proj', sessionId, 'subagents/agent-1.jsonl'), '{}\n');
  await write(at('file-history', sessionId, 'file@v1'), 'old');
  await write(at('session-env', sessionId, 'hook.sh'), 'x');
  await write(at('jobs', sessionId.slice(0, 8), 'state.json'), { sessionId, state: 'done' });
}

async function snapshot(root: string, dir = root): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const name = relative(root, path);
    if (entry.isSymbolicLink()) found[name] = `link:${await readlink(path)}`;
    else if (entry.isDirectory()) Object.assign(found, await snapshot(root, path));
    else found[name] = createHash('sha1').update(await readFile(path)).digest('hex');
  }
  return found;
}

const nobodyAlive = () => false;

describe('renameSessionIn', () => {
  it('writes the title only in the right account', async () => {
    const home = await makeHome();
    const untouched = await makeAccountWithSession(home, '.claude-a');
    const second = await makeAccountWithSession(home, '.claude-b');

    await renameSessionIn(second.account, id, '  New name  ', nobodyAlive);

    expect(first(await readSessions(second.account))?.title).toBe('New name');
    expect(first(await readSessions(untouched.account))?.title).toBe('hi');
  });

  it('refuses a blank title and an open session', async () => {
    const { account, at } = await makeAccountWithSession();
    await expect(renameSessionIn(account, id, '   ', nobodyAlive)).rejects.toThrow('vazio');
    await write(at('sessions/1.json'), { pid: 1, sessionId: id });
    await expect(renameSessionIn(account, id, 'x', () => true)).rejects.toThrow(SessionOpenError);
  });
});

describe('deleteSessionIn', () => {
  it('removes everything of the session and nothing else', async () => {
    const { account, at } = await makeAccountWithSession();
    await writeSession(account, otherId, conversation);
    await addRelatedData(at, otherId);
    await write(at('history.jsonl'), '{}\n');
    await write(at('plans', `${id}-drafts`, 'plan.md'), 'plan');
    const before = await snapshot(account.configDir);
    await addRelatedData(at, id);

    await deleteSessionIn(account, id, nobodyAlive);

    const after = await snapshot(account.configDir);
    const main = `projects/-tmp-proj/${id}.jsonl`;
    const marker = Object.keys(after).filter((name) => !(name in before));
    expect(marker.filter((name) => name.includes(id))).toEqual([]);
    expect(after).not.toHaveProperty([main]);
    expect(Object.fromEntries(Object.entries(before).filter(([name]) => !isEqual(name, main)))).toEqual(
      Object.fromEntries(Object.entries(after).filter(([name]) => name in before)),
    );
  });

  it('keeps a job folder that belongs to another session with the same prefix', async () => {
    const { account, at } = await makeAccountWithSession();
    await write(at('jobs', id.slice(0, 8), 'state.json'), { sessionId: otherId });

    await deleteSessionIn(account, id, nobodyAlive);

    expect(await snapshot(at('jobs'))).toHaveProperty([`${id.slice(0, 8)}/state.json`]);
  });

  it.each([
    ['registered with a live process', { 'sessions/1.json': { pid: 1, sessionId: id } }],
    [
      'resumed by a live background job',
      {
        'sessions/1.json': { pid: 1, sessionId: otherId },
        [`jobs/${id.slice(0, 8)}/state.json`]: { sessionId: id, resumeSessionId: otherId },
      },
    ],
  ])('refuses a session %s without deleting anything', async (_, files) => {
    const { account, at } = await makeAccountWithSession();
    for (const [name, content] of Object.entries(files)) await write(at(name), content);
    const before = await snapshot(account.configDir);

    await expect(deleteSessionIn(account, id, () => true)).rejects.toThrow(SessionOpenError);

    expect(await snapshot(account.configDir)).toEqual(before);
  });

  it('never follows a symlink out of the account', async () => {
    const { account, at } = await makeAccountWithSession();
    const outside = await makeHome();
    await write(join(outside, 'keep'), 'x');
    await write(join(outside, id, 'keep'), 'y');
    await write(at('session-env/placeholder'), '');
    await symlink(outside, at('session-env', id));
    await symlink(outside, at('file-history'));
    const before = await snapshot(outside);

    await expect(deleteSessionIn(account, id, nobodyAlive)).rejects.toThrow(OutsideAccountError);

    expect(await snapshot(outside)).toEqual(before);
  });

  it('leaves the same id in another account untouched', async () => {
    const home = await makeHome();
    const first = await makeAccountWithSession(home, '.claude-a');
    const second = await makeAccountWithSession(home, '.claude-b');
    await addRelatedData(second.at, id);
    const before = await snapshot(second.account.configDir);

    await deleteSessionIn(first.account, id, nobodyAlive);

    expect(await snapshot(second.account.configDir)).toEqual(before);
  });

  it('rejects an unknown session and an id that is a path', async () => {
    const { account } = await makeAccountWithSession();
    await expect(deleteSessionIn(account, otherId, nobodyAlive)).rejects.toThrow(SessionNotFoundError);
    await expect(deleteSessionIn(account, '../..', nobodyAlive)).rejects.toThrow();
    await expect(lstat(account.configDir)).resolves.toBeDefined();
  });
});
