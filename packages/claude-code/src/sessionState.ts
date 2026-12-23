import { join } from 'node:path';
import { compact, isEqual, some } from 'lodash-es';
import { z } from 'zod';
import type { Account } from '@atrio/core';
import { readJson } from './json';
import { openSessionIds, processAlive } from './openSessions';

const Job = z.object({ sessionId: z.string().optional(), resumeSessionId: z.string().optional() });

export const jobDirectory = (account: Account, sessionId: string): string =>
  join(account.configDir, 'jobs', sessionId.slice(0, 8));

/** IDs que o registro de segundo plano liga à sessão; vazio se o registro for de outra. */
export async function backgroundJobIds(account: Account, sessionId: string): Promise<string[]> {
  const state = Job.safeParse(await readJson(join(jobDirectory(account, sessionId), 'state.json'))).data;
  const ids = compact([state?.sessionId, state?.resumeSessionId]);
  return some(ids, (id) => isEqual(id, sessionId)) ? ids : [];
}

export async function assertSessionClosed(account: Account, sessionId: string, isAlive = processAlive): Promise<void> {
  const open = await openSessionIds(account.configDir, isAlive);
  const related = [sessionId, ...(await backgroundJobIds(account, sessionId))];
  if (some(related, (id) => open.has(id))) throw new SessionOpenError();
}

export class SessionOpenError extends Error {
  constructor() {
    super('A sessão está aberta. Feche-a antes, ou use /rename dentro dela.');
    this.name = 'SessionOpenError';
  }
}
