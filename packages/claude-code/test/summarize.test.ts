import { describe, expect, it } from 'vitest';
import type { ConversationItem } from '@atrio/core';
import { summarize } from '../src';
import { at, makeAccount, makeHome } from './fixtures';

const text = (markdown: string, role: 'user' | 'claude' = 'user'): ConversationItem => ({
  type: 'text',
  id: markdown.slice(0, 20),
  role,
  at: at(0),
  markdown,
});

async function callWith(items: ConversationItem[]) {
  const account = await makeAccount(await makeHome());
  const calls: { args: string[]; env: NodeJS.ProcessEnv; stdin: string }[] = [];
  process.env.CLAUDE_CODE_SESSION_ID = 'inherited';
  process.env.ANTHROPIC_BASE_URL = 'inherited';
  const result = await summarize(account, items, async (args, env, stdin) => {
    calls.push({ args, env, stdin });
    return '  Summary.  \n';
  });
  const [call] = calls;
  if (!call) throw new Error('runner not called');
  return { account, result, ...call };
}

describe('summarize', () => {
  it('calls Claude Code in the owning account without tools or a new session', async () => {
    const { account, result, args, env } = await callWith([text('hi')]);

    expect(result).toBe('Summary.');
    expect(args.join(' ')).toBe(
      '-p --model claude-haiku-5-5 --tools  --no-session-persistence --safe-mode --strict-mcp-config',
    );
    expect(env.CLAUDE_CONFIG_DIR).toBe(account.configDir);
    expect(Object.keys(env).filter((key) => /^(CLAUDE|ANTHROPIC)/.test(key))).toEqual(['CLAUDE_CONFIG_DIR']);
  });

  it('asks for the four sections', async () => {
    const { stdin } = await callWith([text('hi')]);

    for (const title of ['Pedido', 'Feito', 'Decisões', 'Pendente']) expect(stdin).toContain(title);
  });

  it('sends only the texts, never tool results', async () => {
    const { stdin } = await callWith([
      text('request'),
      { type: 'tool', id: 't', name: 'Bash', input: 'secret', result: 'secret' },
      text('done', 'claude'),
    ]);

    expect(stdin).toContain('Usuário: request');
    expect(stdin).toContain('Claude: done');
    expect(stdin).not.toContain('secret');
  });

  it('cuts the middle of a long conversation', async () => {
    const { stdin } = await callWith([text(`start ${'a'.repeat(100000)}`), text(`${'b'.repeat(100000)} end`)]);

    expect(stdin.length).toBeLessThan(70000);
    expect(stdin).toContain('start');
    expect(stdin).toContain('end');
  });

  it('reports why it failed', async () => {
    const account = await makeAccount(await makeHome());
    const failing = async () => {
      throw new Error('not logged in');
    };
    await expect(summarize(account, [text('hi')], failing)).rejects.toThrow('not logged in');
    await expect(summarize(account, [], failing)).rejects.toThrow('não há mensagens');
    await expect(summarize(account, [text('hi')], async () => ' ')).rejects.toThrow('vazia');
  });
});
