import { isEmpty } from 'lodash-es';
import type { Account } from '@atrio/core';
import { processAlive } from './openSessions';
import { runSdkInAccount } from './runSdkInAccount';
import { findSessionFiles } from './sessionFiles';
import { assertSessionClosed } from './sessionState';

export async function renameSessionIn(account: Account, sessionId: string, title: string, isAlive = processAlive) {
  const trimmed = title.trim();
  if (isEmpty(trimmed)) throw new Error('O nome não pode ser vazio.');
  await findSessionFiles(account, sessionId);
  await assertSessionClosed(account, sessionId, isAlive);
  await runSdkInAccount(account, ['rename', sessionId, trimmed]);
}
