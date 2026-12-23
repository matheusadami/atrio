import { join } from 'node:path';
import { isEqual } from 'lodash-es';
import { z } from 'zod';
import { readJson } from './json';
import { listDir } from './sessionFiles';

const Registration = z.object({ pid: z.number().int().positive(), sessionId: z.string() });

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return isEqual((error as NodeJS.ErrnoException).code, 'EPERM');
  }
}

/** Só os `.json` são lidos: os `.key` ao lado deles guardam segredos. */
export async function openSessionIds(configDir: string, isAlive = processAlive): Promise<Set<string>> {
  const dir = join(configDir, 'sessions');
  const files = (await listDir(dir)).filter((entry) => entry.name.endsWith('.json'));
  const found = await Promise.all(files.map(async (entry) => Registration.safeParse(await readJson(join(dir, entry.name)))));
  return new Set(found.flatMap((r) => (r.success && isAlive(r.data.pid) ? [r.data.sessionId] : [])));
}
