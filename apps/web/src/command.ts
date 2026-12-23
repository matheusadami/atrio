import { isNil } from 'lodash-es';
import type { Account, Session } from '@atrio/core';

const quote = (value: string): string => `"${value.replace(/["\\$`]/g, '\\$&')}"`;

/** Comando pronto para retomar no terminal; sem retorno se a pasta do projeto não existir. */
export function resumeCommand(session: Session, account: Account) {
  if (isNil(session.project) || !session.projectExists) return;
  const claude = account.isDefault
    ? 'env -u CLAUDE_CONFIG_DIR claude'
    : `CLAUDE_CONFIG_DIR=${quote(account.configDir)} command claude`;
  return `cd ${quote(session.project)} && ${claude} --resume ${session.sessionId}`;
}
