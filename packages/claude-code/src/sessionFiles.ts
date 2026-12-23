import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { groupBy, isEmpty, isEqual, maxBy, values } from 'lodash-es';
import { SessionId, type Account } from '@atrio/core';
import { isAbsent } from './fsErrors';

export interface FileStamp {
  path: string;
  mtimeMs: number;
  size: number;
}

export interface SessionFiles {
  sessionId: string;
  main: FileStamp;
  subagents: FileStamp[];
}

export async function listDir(path: string) {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (isAbsent(error)) return [];
    throw error;
  }
}

async function readFileStamp(path: string): Promise<FileStamp> {
  const { mtimeMs, size } = await stat(path);
  return { path, mtimeMs, size };
}

async function listJsonlRecursively(dir: string): Promise<FileStamp[]> {
  const found = await Promise.all(
    (await listDir(dir)).map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return listJsonlRecursively(path);
      return entry.name.endsWith('.jsonl') ? [await readFileStamp(path)] : [];
    }),
  );
  return found.flat();
}

async function listProjectSessions(dir: string): Promise<SessionFiles[]> {
  const entries = (await listDir(dir)).filter((entry) => entry.name.endsWith('.jsonl') && !entry.isDirectory());
  const found = await Promise.all(
    entries.map(async (entry): Promise<SessionFiles[]> => {
      const sessionId = entry.name.slice(0, -'.jsonl'.length);
      if (!SessionId.safeParse(sessionId).success) return [];
      try {
        const main = await readFileStamp(join(dir, entry.name));
        const subagents = await listJsonlRecursively(join(dir, sessionId, 'subagents')).catch(() => []);
        return [{ sessionId, main, subagents }];
      } catch {
        return [];
      }
    }),
  );
  return found.flat();
}

/** Uma entrada por sessão; se o mesmo ID existir em dois projetos, vale o arquivo mais recente. */
export async function listSessionFiles(account: Account): Promise<SessionFiles[]> {
  const root = join(account.configDir, 'projects');
  const projects = (await listDir(root)).filter((entry) => !entry.isFile());
  const all = (await Promise.all(projects.map((project) => listProjectSessions(join(root, project.name))))).flat();
  return values(groupBy(all, 'sessionId')).flatMap((same) => {
    const newest = maxBy(same, (files) => files.main.mtimeMs);
    return newest ? [newest] : [];
  });
}

export async function findSessionFiles(account: Account, sessionId: string): Promise<SessionFiles> {
  const id = SessionId.parse(sessionId);
  const found = (await listSessionFiles(account)).filter((files) => isEqual(files.sessionId, id));
  const [files] = found;
  if (isEmpty(found) || !files) throw new SessionNotFoundError(id);
  return files;
}

export class SessionNotFoundError extends Error {
  constructor(sessionId: string) {
    super(`Sessão não encontrada: ${sessionId}`);
    this.name = 'SessionNotFoundError';
  }
}
