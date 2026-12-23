import { dirname } from 'node:path';
import { omitBy } from 'lodash-es';
import type { Account } from '@atrio/core';

/**
 * Ambiente de um processo filho que deve agir na conta, sem variáveis herdadas do Claude Code.
 * A conta padrão é a usada quando CLAUDE_CONFIG_DIR não existe.
 */
export function environmentForAccount(account: Account, inherited = process.env): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = omitBy(inherited, (_, key) => /^(CLAUDE|ANTHROPIC)/.test(key));
  if (account.isDefault) clean.HOME = dirname(account.configDir);
  else clean.CLAUDE_CONFIG_DIR = account.configDir;
  return clean;
}
