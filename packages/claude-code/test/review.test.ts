import { access, chmod, mkdir, symlink } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { first } from 'lodash-es';
import { afterEach, describe, expect, it } from 'vitest';
import {
  deleteSessionIn,
  discoverAccounts,
  environmentForAccount,
  LeftoverError,
  OutsideAccountError,
  readConversation,
  readSessions,
  runClaudeCli,
} from '../src';
import {
  assistantLine,
  at,
  costState,
  jsonl,
  makeAccount,
  makeHome,
  textBlock,
  userLine,
  uuid,
  write,
  writeSession,
} from './fixtures';

const id = uuid(1);
const nobodyAlive = () => false;
const conversation = [userLine('hi'), assistantLine('m1', [textBlock('a')])];
const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

const locked: string[] = [];
const lock = async (path: string, mode: number) => {
  await chmod(path, mode);
  locked.push(path);
};
afterEach(async () => {
  await Promise.all(locked.splice(0).map((path) => chmod(path, 0o700).catch(() => {})));
});

describe('deletion safety', () => {
  it('refuses a project folder that links outside the account, deleting nothing', async () => {
    const account = await makeAccount(await makeHome());
    const outside = await makeHome();
    await write(join(outside, `${id}.jsonl`), jsonl(conversation));
    await symlink(outside, join(account.configDir, 'projects/-linked'));

    await expect(deleteSessionIn(account, id, nobodyAlive)).rejects.toThrow(OutsideAccountError);

    expect(await exists(join(outside, `${id}.jsonl`))).toBe(true);
  });

  it('never deletes through an account whose projects belong to another one', async () => {
    const home = await makeHome();
    const owner = await makeAccount(home, '.claude-a');
    const path = await writeSession(owner, id, conversation);
    const borrower = { ...owner, id: 'claude-b', configDir: join(home, '.claude-b') };
    await mkdir(borrower.configDir);
    await symlink(join(owner.configDir, 'projects'), join(borrower.configDir, 'projects'));

    expect((await discoverAccounts(home, [borrower.configDir, owner.configDir])).map((account) => account.id)).toEqual(['claude-a']);
    await expect(deleteSessionIn(borrower, id, nobodyAlive)).rejects.toThrow(OutsideAccountError);
    expect(await exists(path)).toBe(true);
  });

  it('keeps the session listed and retryable when something cannot be removed', async () => {
    const account = await makeAccount(await makeHome());
    const path = await writeSession(account, id, conversation);
    const history = join(account.configDir, 'file-history', id);
    await write(join(history, 'v1'), 'old');
    await lock(history, 0o500);

    await expect(deleteSessionIn(account, id, nobodyAlive)).rejects.toThrow(LeftoverError);
    expect(await exists(path)).toBe(true);

    await chmod(history, 0o700);
    await deleteSessionIn(account, id, nobodyAlive);
    expect(await exists(path)).toBe(false);
    expect(await exists(history)).toBe(false);
  });

  it('never reports success for data it cannot see', async () => {
    const account = await makeAccount(await makeHome());
    const path = await writeSession(account, id, conversation);
    await write(join(account.configDir, 'file-history', id, 'v1'), 'old');
    await lock(join(account.configDir, 'file-history'), 0o000);

    await expect(deleteSessionIn(account, id, nobodyAlive)).rejects.toThrow();
    expect(await exists(path)).toBe(true);
  });

  it('keeps the default account inside its own home', async () => {
    const home = await makeHome();
    const account = { ...(await makeAccount(home, '.claude')), isDefault: true };
    expect(environmentForAccount(account, { HOME: '/somewhere/else' }).HOME).toBe(home);
  });
});

describe('reading', () => {
  it('fails an account whose projects folder cannot be read instead of showing it empty', async () => {
    const account = await makeAccount(await makeHome());
    await writeSession(account, id, conversation);
    await lock(join(account.configDir, 'projects'), 0o000);
    await expect(readSessions(account)).rejects.toThrow();
  });

  it('does not add twice a subagent response already in the recorded total', async () => {
    const big = { input_tokens: 0, output_tokens: 100000 };
    const account = await makeAccount(await makeHome());
    const startTime = Date.parse(at(0));
    const path = await writeSession(account, id, [
      userLine('hi', 0),
      assistantLine('m1', [], 1, big),
      costState(4, { startTime, totalDuration: 8 * 60000 }),
    ]);
    await write(
      join(path.replace('.jsonl', ''), 'subagents/agent-1.jsonl'),
      jsonl([assistantLine('before', [], 5, big)]),
    );

    expect(first(await readSessions(account))?.cost).toEqual({ usd: 4, estimated: false });
  });

  it('survives a subagent file that repeats the call that created it', async () => {
    const account = await makeAccount(await makeHome());
    const spawn = assistantLine('m1', [{ type: 'tool_use', id: 't1', name: 'Agent', input: {} }]);
    const path = await writeSession(account, id, [spawn]);
    const agents = join(path.replace('.jsonl', ''), 'subagents');
    await write(join(agents, 'agent-1.jsonl'), jsonl([spawn, userLine('task', 1, { isSidechain: true })]));
    await write(join(agents, 'agent-1.meta.json'), { toolUseId: 't1' });

    const [tool] = await readConversation(account, id);

    expect(tool).toMatchObject({ type: 'tool', agent: [{ type: 'tool' }, { markdown: 'task' }] });
  });

  it('keeps a prompt that only mentions a command tag', async () => {
    const account = await makeAccount(await makeHome());
    const prompt = 'why does <command-name>zz</command-name> break?';
    await writeSession(account, id, [userLine(prompt)]);
    expect(await readConversation(account, id)).toMatchObject([{ markdown: prompt }]);
  });
});

describe('runClaudeCli', () => {
  it('rejects instead of crashing when claude exits without reading its input', async () => {
    const bin = await makeHome();
    await write(join(bin, 'claude'), '#!/bin/sh\necho "not logged in" >&2\nexit 1\n');
    await chmod(join(bin, 'claude'), 0o755);
    const env = { PATH: `${bin}${delimiter}${process.env.PATH}` };

    await expect(runClaudeCli([], env, 'x'.repeat(2000000))).rejects.toThrow('not logged in');
  });
});
