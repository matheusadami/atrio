import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readConversation } from '../src';
import { assistantLine, at, jsonl, makeAccount, makeHome, textBlock, userLine, uuid, write, writeSession } from './fixtures';

const conversationFrom = async (lines: unknown[]) => {
  const account = await makeAccount(await makeHome());
  await writeSession(account, uuid(1), lines);
  return readConversation(account, uuid(1));
};

const call = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input });
const result = (id: string, content: unknown) => userLine([{ type: 'tool_result', tool_use_id: id, content }]);

describe('readConversation', () => {
  it('keeps messages in order with their time and attaches tool results', async () => {
    const items = await conversationFrom([
      userLine('question', 0),
      assistantLine('m1', [textBlock('let me check')], 1),
      assistantLine('m1', [call('t1', 'Read', { file_path: '/a_b' })], 1),
      result('t1', [{ type: 'text', text: 'contents' }]),
      assistantLine('m2', [textBlock('ready')], 2),
    ]);

    expect(items).toMatchObject([
      { type: 'text', role: 'user', at: at(0), markdown: 'question' },
      { type: 'text', role: 'claude', markdown: 'let me check' },
      { type: 'tool', name: 'Read', result: 'contents' },
      { type: 'text', role: 'claude', markdown: 'ready' },
    ]);
    expect(items[2]).toHaveProperty('input', expect.stringContaining('"file_path"'));
  });

  it('hides internal messages, local commands and reminders', async () => {
    const items = await conversationFrom([
      userLine('meta', 0, { isMeta: true }),
      userLine('<command-name>/model</command-name><command-args></command-args>'),
      userLine('<local-command-stdout>ok</local-command-stdout>'),
      userLine('<system-reminder>secret</system-reminder>\nvisible'),
      userLine('<task-notification>x</task-notification>'),
      userLine('from another agent', 0, { origin: { kind: 'peer' } }),
      userLine('[Request interrupted by user]'),
      userLine('<command-message>x</command-message><command-name>/plan</command-name><command-args>do this</command-args>'),
    ]);

    expect(items.map((item) => ('markdown' in item ? item.markdown : ''))).toEqual(['visible', '/plan do this']);
  });

  it('marks compaction and keeps what came before', async () => {
    const items = await conversationFrom([
      userLine('before'),
      { type: 'system', subtype: 'compact_boundary', uuid: 'c1', timestamp: at(1) },
      userLine('internal summary', 1, { isCompactSummary: true }),
      userLine('after', 2),
    ]);

    expect(items.map((item) => item.type)).toEqual(['text', 'compaction', 'text']);
  });

  it('nests the subagent conversation under its tool call', async () => {
    const account = await makeAccount(await makeHome());
    const path = await writeSession(account, uuid(1), [assistantLine('m1', [call('t1', 'Agent', {})])]);
    const agents = join(path.replace('.jsonl', ''), 'subagents');
    await write(join(agents, 'agent-1.jsonl'), jsonl([userLine('task', 1, { isSidechain: true })]));
    await write(join(agents, 'agent-1.meta.json'), { toolUseId: 't1' });

    const [tool] = await readConversation(account, uuid(1));

    expect(tool).toMatchObject({ type: 'tool', agent: [{ markdown: 'task' }] });
  });

  it('cuts huge tool output', async () => {
    const [tool] = await conversationFrom([assistantLine('m1', [call('t1', 'Bash', {})]), result('t1', 'x'.repeat(500000))]);
    expect(tool).toMatchObject({ type: 'tool' });
    expect(JSON.stringify(tool).length).toBeLessThan(25000);
  });

  it('refuses a session id that is not a uuid', async () => {
    const account = await makeAccount(await makeHome());
    await expect(readConversation(account, '../x')).rejects.toThrow();
  });
});
