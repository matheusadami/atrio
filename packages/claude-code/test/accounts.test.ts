import { first } from 'lodash-es';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoverAccounts } from '../src';
import { makeAccount, makeHome, write } from './fixtures';

describe('discoverAccounts', () => {
  it('looks only at the default folder unless another one was added', async () => {
    const home = await makeHome();
    await makeAccount(home, '.claude');
    await makeAccount(home, '.claude-work');

    expect((await discoverAccounts(home, [])).map((a) => a.name)).toEqual(['Padrão']);
  });

  it('exposes just email and organization', async () => {
    const home = await makeHome();
    const account = await makeAccount(home, '.claude-work');
    await write(join(account.configDir, '.claude.json'), {
      oauthAccount: { emailAddress: 'a@b.c', organizationName: 'Org', accessToken: 'secret' },
      primaryApiKey: 'secret',
    });

    const found = await discoverAccounts(home, [account.configDir]);

    expect(found).toEqual([
      { id: 'claude-work', name: 'work', configDir: account.configDir, isDefault: false, email: 'a@b.c', organization: 'Org' },
    ]);
    expect(JSON.stringify(found)).not.toContain('secret');
  });

  it('reads the default account file from the home folder', async () => {
    const home = await makeHome();
    await makeAccount(home, '.claude');
    await write(join(home, '.claude.json'), { oauthAccount: { emailAddress: 'd@b.c' } });

    expect(first(await discoverAccounts(home, []))).toMatchObject({ isDefault: true, email: 'd@b.c' });
  });

  it('adds extra folders once, ignoring those without projects', async () => {
    const home = await makeHome();
    const extra = await makeAccount(join(home, 'elsewhere'), '.claude-work');

    const found = await discoverAccounts(home, [extra.configDir, extra.configDir, join(home, 'nothing')]);

    expect(found.map((a) => a.name)).toEqual(['work']);
  });
});
