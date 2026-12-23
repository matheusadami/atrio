import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveFolders } from '../src/folders';
import { makeHome, write } from './fixtures';

async function makeRepo(home: string, name: string, head = 'ref: refs/heads/main\n') {
  const root = join(home, name);
  await write(join(root, '.git/HEAD'), head);
  return root;
}

describe('resolveFolders', () => {
  it('names the repository and current branch of each folder, most recently used first', async () => {
    const home = await makeHome();
    const api = await makeRepo(home, 'api', 'ref: refs/heads/feat/new\n');
    const web = await makeRepo(home, 'web');
    await mkdir(join(api, 'src/deep'), { recursive: true });

    const folders = await resolveFolders([{ path: join(api, 'src/deep') }, { path: web }, { path: api }], home);

    expect(folders).toEqual([
      { path: api, folder: 'api', branch: 'feat/new', recorded: false },
      { path: web, folder: 'web', branch: 'main', recorded: false },
    ]);
  });

  it('reports a worktree under its main repository', async () => {
    const home = await makeHome();
    const repo = await makeRepo(home, 'shop');
    const tree = join(repo, '.claude/worktrees/import');
    await write(join(repo, '.git/worktrees/import/HEAD'), 'ref: refs/heads/feat/import\n');
    await write(join(tree, '.git'), `gitdir: ${join(repo, '.git/worktrees/import')}\n`);

    expect(await resolveFolders([{ path: tree }], home)).toEqual([
      { path: tree, folder: 'shop', worktree: 'import', branch: 'feat/import', recorded: false },
    ]);
  });

  it('leaves the branch absent on a detached head', async () => {
    const home = await makeHome();
    const repo = await makeRepo(home, 'api', '4792318aaaa\n');

    expect(await resolveFolders([{ path: repo }], home)).toEqual([{ path: repo, folder: 'api', recorded: false }]);
  });

  it('keeps the recorded branch of a folder that no longer exists', async () => {
    const home = await makeHome();
    const gone = join(home, 'gone');

    expect(await resolveFolders([{ path: gone, branch: 'fix/old' }], home)).toEqual([
      { path: gone, folder: 'gone', branch: 'fix/old', recorded: true },
    ]);
  });

  it('falls back to the starting folder when no folder is a repository', async () => {
    const home = await makeHome();
    const plain = join(home, 'Projects');
    await mkdir(plain);

    expect(await resolveFolders([{ path: plain }], plain)).toEqual([{ path: plain, folder: 'Projects', recorded: false }]);
    expect(await resolveFolders([], undefined)).toEqual([]);
  });
});
