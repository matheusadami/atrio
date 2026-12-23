import { appendFile, chmod, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { first, isEqual } from 'lodash-es';
import { describe, expect, it } from 'vitest';
import { openSessionIds, readSearchIndex, readSearchItems, readSessions } from '../src';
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

const makeTestAccount = async () => makeAccount(await makeHome());
const readSingleSession = async (lines: unknown[]) => {
  const account = await makeTestAccount();
  await writeSession(account, uuid(1), lines);
  const [session] = await readSessions(account);
  if (!session) throw new Error('no session');
  return { account, session };
};

describe('readSessions', () => {
  it('counts tokens once per message and adds subagents', async () => {
    const account = await makeTestAccount();
    const usage = {
      input_tokens: 1,
      output_tokens: 2,
      cache_read_input_tokens: 3,
      cache_creation_input_tokens: 9,
      cache_creation: { ephemeral_5m_input_tokens: 4, ephemeral_1h_input_tokens: 5 },
    };
    const path = await writeSession(account, uuid(1), [
      userLine('hi'),
      assistantLine('m1', [textBlock('a')], 1, { ...usage, output_tokens: 1 }),
      assistantLine('m1', [textBlock('b')], 2, usage),
      { ...assistantLine('m2', [textBlock('x')], 3), message: { id: 'm2', model: '<synthetic>', usage, content: [] } },
    ]);
    await write(join(path.replace('.jsonl', ''), 'subagents/nested/agent-1.jsonl'), jsonl([assistantLine('s1', [], 2, usage)]));

    const [session, ...others] = await readSessions(account);

    expect(others).toEqual([]);
    expect(session?.usage).toEqual({ input: 2, output: 4, cacheRead: 6, cacheWrite5m: 8, cacheWrite1h: 10 });
    expect(session?.models).toEqual(['claude-sonnet-5-6']);
  });

  it('skips invalid and half written lines', async () => {
    const account = await makeTestAccount();
    const path = await writeSession(account, uuid(1), [userLine('hi'), assistantLine('m1', [textBlock('a')])]);
    await appendFile(path, 'not json\n{"type":"assistant","mess');

    const [session] = await readSessions(account);

    expect(session).toMatchObject({ unreadable: false, isEmpty: false, title: 'hi' });
  });

  it('adds only responses after the last cost record to the recorded total', async () => {
    const big = { input_tokens: 0, output_tokens: 100000 };
    const recorded = await readSingleSession([userLine('hi'), assistantLine('m1', [], 1, big), costState(2)]);
    expect(recorded.session.cost).toEqual({ usd: 2, estimated: false });
    expect(recorded.session).toMatchObject({ linesAdded: 3, linesRemoved: 1 });

    const later = await readSingleSession([
      userLine('hi'),
      assistantLine('m1', [], 1, big),
      costState(2),
      assistantLine('m1', [], 2, big),
      assistantLine('m2', [], 3, big),
    ]);
    expect(later.session.cost).toEqual({ usd: 3, estimated: true });
  });

  it('places subagent responses before or after the cost record by time', async () => {
    const account = await makeTestAccount();
    const big = { input_tokens: 0, output_tokens: 100000 };
    const path = await writeSession(account, uuid(1), [userLine('hi', 0), assistantLine('m1', [], 5, big), costState(2)]);
    await write(
      join(path.replace('.jsonl', ''), 'subagents/agent-1.jsonl'),
      jsonl([assistantLine('before', [], 4, big), assistantLine('after', [], 6, big)]),
    );

    const [session] = await readSessions(account);

    expect(session?.cost).toEqual({ usd: 3, estimated: true });
  });

  it('estimates when the recorded total has unknown models', async () => {
    const big = { input_tokens: 0, output_tokens: 100000 };
    const { session } = await readSingleSession([assistantLine('m1', [], 1, big), costState(9, { hasUnknownModelCost: true })]);
    expect(session.cost).toEqual({ usd: 1, estimated: true });
  });

  it('derives the session fields', async () => {
    const { session } = await readSingleSession([
      userLine('first', 0),
      assistantLine('m1', [textBlock('a')], 2),
      { type: 'system', subtype: 'turn_duration', durationMs: 500, timestamp: at(2) },
      userLine('last', 3, { gitBranch: 'dev', cwd: '/tmp/other' }),
      assistantLine('m2', [textBlock('b')], 10, undefined, { gitBranch: 'dev', version: '2.2.0' }),
      { type: 'system', subtype: 'turn_duration', durationMs: 700, timestamp: at(10) },
      { type: 'ai-title', aiTitle: 'From AI' },
      { type: 'custom-title', customTitle: 'Mine' },
      { type: 'pr-link', prUrl: 'https://github.com/o/api/pull/1', prNumber: 1, prRepository: 'o/api' },
      { type: 'pr-link', prUrl: 'https://github.com/o/web/pull/7', prNumber: 7, prRepository: 'o/web' },
      { type: 'pr-link', prUrl: 'https://github.com/o/api/pull/1', prNumber: 1, prRepository: 'o/api' },
      { type: 'pr-link', prUrl: 'javascript:alert(1)' },
      { type: 'continued-in', continuedInSessionId: uuid(2) },
    ]);

    expect(session).toMatchObject({
      title: 'Mine',
      titleSource: 'custom',
      firstPrompt: 'first',
      lastPrompt: 'last',
      project: '/tmp/proj',
      projectExists: false,
      folders: [
        { path: '/tmp/proj', folder: 'proj', branch: 'dev', recorded: true },
        { path: '/tmp/other', folder: 'other', branch: 'dev', recorded: true },
      ],
      version: '2.2.0',
      startedAt: at(0),
      lastActivityAt: at(10),
      durationMs: 600000,
      responseMs: 1200,
      mainModel: 'claude-sonnet-5-6',
      prs: [
        { url: 'https://github.com/o/api/pull/1', repo: 'api', number: 1 },
        { url: 'https://github.com/o/web/pull/7', repo: 'web', number: 7 },
      ],
      continuedIn: uuid(2),
    });
  });

  it('marks a session without responses as empty and leaves missing data absent', async () => {
    const { session } = await readSingleSession([userLine('hi')]);
    expect(session.isEmpty).toBe(true);
    for (const key of ['usage', 'mainModel', 'responseMs', 'linesAdded'] as const) {
      expect(session[key]).toBeUndefined();
    }
    expect(session.prs).toEqual([]);
    expect(session.cost).toEqual({ estimated: false });
  });

  it('never exposes snake_case properties', async () => {
    const { session } = await readSingleSession([userLine('hi'), assistantLine('m1', [textBlock('a')]), costState(1)]);
    expect(Object.keys(session).join()).not.toContain('_');
  });

  it('flags an unreadable file and ignores anything that is not a session', async () => {
    const account = await makeTestAccount();
    const path = await writeSession(account, uuid(1), [userLine('hi')]);
    await write(join(dirname(path), 'garbage.jsonl'), '{}');
    await write(join(dirname(path), `${uuid(2)}.jsonl`), 'nothing readable');
    await mkdir(join(dirname(path), uuid(3), 'subagents'), { recursive: true });
    await chmod(path, 0o000);

    const sessions = await readSessions(account);

    expect(sessions.map((s) => [s.sessionId, s.unreadable, s.isEmpty]).sort()).toEqual([
      [uuid(1), true, false],
      [uuid(2), true, false],
    ]);
  });

  it('reads the file again only after it changes', async () => {
    const account = await makeTestAccount();
    const path = await writeSession(account, uuid(1), [userLine('one'), assistantLine('m1', [textBlock('a')])]);
    const [initial] = await readSessions(account);
    const [repeated] = await readSessions(account);
    expect(repeated).toEqual(initial);
    await appendFile(path, jsonl([{ type: 'custom-title', customTitle: 'Renamed' }]));
    expect(first(await readSessions(account))?.title).toBe('Renamed');
  });

  it('offers only visible user and claude texts to the search', async () => {
    const { account } = await readSingleSession([
      userLine('question'),
      userLine('internal', 0, { isMeta: true }),
      assistantLine('m1', [textBlock('answer'), { type: 'tool_use', id: 't1', name: 'Bash', input: {} }]),
      userLine([{ type: 'tool_result', tool_use_id: 't1', content: 'output' }]),
    ]);
    const items = await readSearchItems(account, uuid(1));
    expect(items.map((item) => item.markdown)).toEqual(['question', 'answer']);
  });
});

describe('readSearchIndex', () => {
  it('gives the searchable texts of every session of the account at once', async () => {
    const account = await makeTestAccount();
    await writeSession(account, uuid(1), [userLine('one')]);
    await writeSession(account, uuid(2), [userLine('two')]);

    const itemsBySession = await readSearchIndex(account);

    expect([...itemsBySession].map(([sessionId, items]) => [sessionId, first(items)?.markdown]).sort()).toEqual([
      [uuid(1), 'one'],
      [uuid(2), 'two'],
    ]);
  });
});

describe('openSessionIds', () => {
  it('lists sessions whose process is alive without reading key files', async () => {
    const account = await makeTestAccount();
    const dir = join(account.configDir, 'sessions');
    await write(join(dir, '10.json'), { pid: 10, sessionId: uuid(1) });
    await write(join(dir, '11.json'), { pid: 11, sessionId: uuid(2) });
    await write(join(dir, '12.key'), { pid: 10, sessionId: uuid(3) });

    const open = await openSessionIds(account.configDir, (pid) => isEqual(pid, 10));

    expect([...open]).toEqual([uuid(1)]);
  });
});
