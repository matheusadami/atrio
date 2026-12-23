import { lstat, realpath, rm } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { isEmpty } from 'lodash-es';
import type { Account } from '@atrio/core';
import { isAbsent } from './fsErrors';
import { processAlive } from './openSessions';
import { runSdkInAccount } from './runSdkInAccount';
import { findSessionFiles, listDir } from './sessionFiles';
import { assertSessionClosed, backgroundJobIds, jobDirectory } from './sessionState';

async function pathExists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (isAbsent(error)) return false;
    throw error;
  }
}

async function existingPaths(paths: string[]): Promise<string[]> {
  const present = await Promise.all(paths.map(pathExists));
  return paths.filter((_, i) => present[i]);
}

/** Verdadeiro se a pasta que contém o caminho, já sem symlinks, continua dentro da conta. */
async function isInsideAccount(account: Account, path: string): Promise<boolean> {
  const root = await realpath(account.configDir);
  const parent = await realpath(dirname(path));
  return `${parent}${sep}`.startsWith(`${root}${sep}`);
}

/** O que a sessão tem em `projects/`, apagado junto com a conversa. */
async function transcriptPaths(account: Account, sessionId: string): Promise<string[]> {
  const projects = join(account.configDir, 'projects');
  return existingPaths(
    (await listDir(projects)).flatMap((project) => [
      join(projects, project.name, `${sessionId}.jsonl`),
      join(projects, project.name, sessionId),
    ]),
  );
}

/** O que o SDK não apaga. */
async function sidecarPaths(account: Account, sessionId: string): Promise<string[]> {
  const jobs = isEmpty(await backgroundJobIds(account, sessionId)) ? [] : [jobDirectory(account, sessionId)];
  return existingPaths([
    join(account.configDir, 'file-history', sessionId),
    join(account.configDir, 'session-env', sessionId),
    ...jobs,
  ]);
}

async function removeAndVerify(paths: string[]): Promise<void> {
  await Promise.all(paths.map((path) => rm(path, { recursive: true, force: true }).catch(() => {})));
  const remaining = await existingPaths(paths);
  if (!isEmpty(remaining)) throw new LeftoverError(remaining);
}

/**
 * Nada é apagado se algum alvo estiver fora da conta ou não puder ser verificado. A conversa sai por
 * último, pelo SDK: enquanto algo restar, a sessão continua listada e a exclusão pode ser repetida.
 */
export async function deleteSessionIn(account: Account, sessionId: string, isAlive = processAlive): Promise<void> {
  await findSessionFiles(account, sessionId);
  await assertSessionClosed(account, sessionId, isAlive);
  const sidecars = await sidecarPaths(account, sessionId);
  for (const path of [...(await transcriptPaths(account, sessionId)), ...sidecars]) {
    if (!(await isInsideAccount(account, path))) throw new OutsideAccountError(path);
  }
  await removeAndVerify(sidecars);
  await runSdkInAccount(account, ['delete', sessionId]);
  await removeAndVerify(await transcriptPaths(account, sessionId));
}

export class LeftoverError extends Error {
  constructor(readonly paths: string[]) {
    super(`Não foi possível apagar tudo. Restou: ${paths.join(', ')}`);
    this.name = 'LeftoverError';
  }
}

export class OutsideAccountError extends Error {
  constructor(path: string) {
    super(`Nada foi apagado: ${path} fica fora da pasta da conta.`);
    this.name = 'OutsideAccountError';
  }
}
