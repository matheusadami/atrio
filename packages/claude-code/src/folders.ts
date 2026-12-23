import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { compact, isEmpty, isEqual, isNil, uniqBy } from 'lodash-es';
import type { Folder } from '@atrio/core';

export interface WorkingDirectory {
  path: string;
  branch?: string;
}

const readText = (path: string) =>
  readFile(path, 'utf8').then(
    (text) => text.trim(),
    () => undefined,
  );

const statOf = (path: string) =>
  stat(path).then(
    (found) => found,
    () => undefined,
  );

async function findRepositoryRoot(path: string) {
  for (let current = path; !isEqual(current, dirname(current)); current = dirname(current)) {
    const marker = await statOf(join(current, '.git'));
    if (!isNil(marker)) return { root: current, isLinked: marker.isFile() };
  }
  return;
}

/** Lê o `.git` direto do disco: executar `git` numa pasta vinda dos logs poderia rodar a configuração dela. */
async function readRepository(path: string) {
  const found = await findRepositoryRoot(path);
  if (isNil(found)) return;
  const { root, isLinked } = found;
  const link = isLinked ? (await readText(join(root, '.git')))?.match(/^gitdir: (.+)$/m)?.[1] : undefined;
  const gitDir = isNil(link) ? join(root, '.git') : resolve(root, link);
  const branch = (await readText(join(gitDir, 'HEAD')))?.match(/^ref: refs\/heads\/(.+)$/)?.[1];
  const isWorktree = isEqual(basename(dirname(gitDir)), 'worktrees') && isEqual(basename(dirname(dirname(gitDir))), '.git');
  const folder: Folder = {
    path: root,
    folder: basename(isWorktree ? dirname(dirname(dirname(gitDir))) : root),
    recorded: false,
  };
  if (isWorktree) folder.worktree = basename(root);
  if (!isNil(branch)) folder.branch = branch;
  return folder;
}

async function resolveFolder({ path, branch }: WorkingDirectory) {
  const exists = (await statOf(path))?.isDirectory();
  if (exists) return readRepository(path);
  if (isNil(branch)) return;
  return { path, folder: basename(path), branch, recorded: true } satisfies Folder;
}

/** Repositórios por onde a sessão passou, do usado por último ao mais antigo. */
export async function resolveFolders(directories: WorkingDirectory[], project?: string): Promise<Folder[]> {
  const found = uniqBy(compact(await Promise.all(directories.map(resolveFolder))), 'path');
  if (!isEmpty(found) || isNil(project)) return found;
  return [{ path: project, folder: basename(project), recorded: false }];
}
