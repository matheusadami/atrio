import { realpath, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { isEqual, sortBy, uniq, uniqBy } from 'lodash-es';
import { z } from 'zod';
import type { Account } from '@atrio/core';
import { readJson } from './json';

const DEFAULT_ACCOUNT_NAME = 'Padrão';

const ClaudeFile = z.object({
  oauthAccount: z
    .object({ emailAddress: z.string().optional(), organizationName: z.string().optional() })
    .optional(),
});

export async function hasProjectsDir(dir: string): Promise<boolean> {
  return stat(join(dir, 'projects')).then((found) => found.isDirectory(), () => false);
}

const accountIdFromDir = (configDir: string): string => basename(configDir).replace(/^\.+/, '').replace(/[^A-Za-z0-9._-]/g, '-');

async function readAccount(configDir: string, home: string): Promise<Account> {
  const id = accountIdFromDir(configDir);
  const isDefault = isEqual(configDir, join(home, '.claude'));
  const file = join(isDefault ? home : configDir, '.claude.json');
  const oauth = ClaudeFile.safeParse(await readJson(file)).data?.oauthAccount;
  return {
    id,
    name: isDefault ? DEFAULT_ACCOUNT_NAME : id.replace(/^claude-/, ''),
    configDir,
    isDefault,
    email: oauth?.emailAddress,
    organization: oauth?.organizationName,
  };
}

/** Pastas cujo `projects/` é o mesmo viram uma conta só: a dona, e não a que aponta por symlink. */
async function withoutSharedProjects(dirs: string[]): Promise<string[]> {
  const found = await Promise.all(
    dirs.map(async (dir) => {
      const projects = await realpath(join(dir, 'projects'));
      return { dir, projects, borrowed: !isEqual(projects, join(await realpath(dir), 'projects')) };
    }),
  );
  return uniqBy(sortBy(found, 'borrowed'), 'projects').map((entry) => entry.dir);
}

/** Só a pasta `.claude` é procurada; as demais vêm de `extraDirs`. Do `.claude.json` só saem e-mail e organização. */
export async function discoverAccounts(home: string, extraDirs: string[]): Promise<Account[]> {
  const candidates = uniq([join(home, '.claude'), ...extraDirs.map((dir) => resolve(dir))]);
  const flags = await Promise.all(candidates.map(hasProjectsDir));
  const owners = await withoutSharedProjects(candidates.filter((_, i) => flags[i]));
  const accounts = await Promise.all(owners.map((dir) => readAccount(dir, home)));
  const seen = new Set<string>();
  const unique = accounts.map((account) => {
    let id = account.id;
    for (let n = 2; seen.has(id); n += 1) id = `${account.id}-${n}`;
    seen.add(id);
    return { ...account, id };
  });
  return sortBy(unique, 'name');
}
