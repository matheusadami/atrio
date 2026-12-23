import { describe, expect, it } from 'vitest';
import { resumeCommand } from '../src/command';
import { formatDuration, formatTokens, formatUsd, formatDateTime, formatModel } from '../src/format';
import { accounts, id, row } from './fakeApi';

describe('format', () => {
  it('shows a dash for absent values, never zero', () => {
    for (const format of [formatDuration, formatTokens, formatUsd, formatDateTime, formatModel]) {
      expect(format(undefined)).toBe('—');
    }
  });

  it('formats as in the PRD sketch', () => {
    expect(formatDuration(41 * 60000)).toBe('41min');
    expect(formatDuration(89 * 60000)).toBe('1h29');
    expect(formatDuration(30000)).toBe('30s');
    expect(formatTokens(1200000)).toBe('1,2M');
    expect(formatTokens(3400)).toBe('3,4k');
    expect(formatUsd(2.913)).toBe('$2.91');
    expect(formatModel('claude-opus-5-6')).toBe('Opus 5.6');
    expect(formatModel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5');
  });
});

describe('resumeCommand', () => {
  const [first] = accounts;
  if (!first) throw new Error('no account');
  const account = { ...first, isDefault: false };

  it('builds the command with the project and account folders', () => {
    expect(resumeCommand(row(1), account)).toBe(
      `cd "/p/app" && CLAUDE_CONFIG_DIR="/h/.claude" command claude --resume ${id(1)}`,
    );
  });

  it('escapes what the shell would expand', () => {
    expect(resumeCommand(row(1, { project: '/p/a"$(x)`y' }), account)).toContain('cd "/p/a\\"\\$(x)\\`y"');
  });

  it('unsets the variable for the default account', () => {
    expect(resumeCommand(row(1), { ...account, isDefault: true })).toContain('env -u CLAUDE_CONFIG_DIR claude');
  });

  it('is not offered without the project folder', () => {
    expect(resumeCommand(row(1, { projectExists: false }), account)).toBeUndefined();
  });
});
