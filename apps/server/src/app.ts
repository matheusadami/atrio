import { resolve } from 'node:path';
import { Hono } from 'hono';
import { find, first, isEqual, isNil, omit, some, without } from 'lodash-es';
import { z } from 'zod';
import { SessionKey, filtersFromParams, type DeleteResult } from '@atrio/core';
import {
  SessionNotFoundError,
  SessionOpenError,
  deleteSessionIn,
  discoverAccounts,
  hasProjectsDir,
  readConversation,
  readSearchItems,
  renameSessionIn,
  summarize,
  type Runner,
} from '@atrio/claude-code';
import { NotFoundError, createLibrary } from './library';
import { localOnly, requireKey } from './security';
import { staticFiles } from './staticFiles';
import { createStore } from './store';

export interface AppOptions {
  home: string;
  dataDir: string;
  key: string;
  port: number;
  webDir?: string;
  run?: Runner;
  isAlive?: (pid: number) => boolean;
}

class BadRequestError extends Error {}

const Title = z.object({ title: z.string().trim().min(1, 'O nome não pode ser vazio.') });
const Name = z.object({ name: z.string().trim().min(1, 'O nome não pode ser vazio.') });
const NewAccount = z.object({
  dir: z.string().trim().min(1, 'Informe a pasta.'),
  name: z.string({ error: 'Informe o nome.' }).trim().min(1, 'O nome não pode ser vazio.'),
});
const Deletion = z.object({ keys: z.array(SessionKey).min(1), onlyEmpty: z.boolean().optional() });

export function createApp(options: AppOptions): Hono {
  const store = createStore(options.dataDir);
  const library = createLibrary(options.home, store, options.isAlive);
  const app = new Hono();
  const keyOf = (params: Record<string, string>) => SessionKey.parse(params);
  const route = '/api/sessions/:accountId/:sessionId';

  app.use('*', localOnly(options.port));
  app.use('/api/*', requireKey(options.key));

  app.onError((error, c) => {
    if (error instanceof z.ZodError) return c.json({ error: first(error.issues)?.message ?? 'Pedido inválido.' }, 400);
    if (error instanceof BadRequestError) return c.json({ error: error.message }, 400);
    if (error instanceof NotFoundError || error instanceof SessionNotFoundError) {
      return c.json({ error: error.message }, 404);
    }
    if (error instanceof SessionOpenError) return c.json({ error: error.message }, 409);
    return c.json({ error: error.message }, 500);
  });

  app.get('/api/accounts', async (c) => c.json(await library.accounts()));

  app.patch('/api/accounts/:accountId', async (c) => {
    const { id } = await library.account(c.req.param('accountId'));
    await store.renameAccount(id, Name.parse(await c.req.json()).name);
    return c.json(await library.accounts());
  });

  app.post('/api/accounts', async (c) => {
    const { dir, name } = NewAccount.parse(await c.req.json());
    const path = resolve(dir.replace(/^~(?=$|\/)/, options.home));
    if (!(await hasProjectsDir(path))) throw new BadRequestError('Essa pasta não tem uma subpasta "projects".');
    const { extraDirs } = await store.settings();
    const known = await library.accounts();
    const found = await discoverAccounts(options.home, [...extraDirs, path]);
    const added = found.find((account) => isEqual(account.configDir, path));
    if (isNil(added) || some(known, { configDir: path })) throw new BadRequestError('Essa pasta já está na lista.');
    await store.addAccount(path, added.id, name);
    return c.json(await library.accounts());
  });

  app.delete('/api/accounts/:accountId', async (c) => {
    const removed = await library.account(c.req.param('accountId'));
    if (removed.isDefault) throw new BadRequestError('A pasta padrão não pode ser removida.');
    const { names, extraDirs } = await store.settings();
    const before = await discoverAccounts(options.home, extraDirs);
    const after = await discoverAccounts(options.home, without(extraDirs, removed.configDir));
    const renamed = after.flatMap(({ id, configDir }) => {
      const name = names[find(before, { configDir })?.id ?? id];
      return isNil(name) ? [] : [[id, name] as const];
    });
    await store.removeAccount(removed.configDir, {
      ...omit(names, before.map((account) => account.id)),
      ...Object.fromEntries(renamed),
    });
    return c.json(await library.accounts());
  });

  app.get('/api/sessions', async (c) => {
    const params = new URL(c.req.url).searchParams;
    return c.json(await library.list(filtersFromParams(params), params.get('q') ?? ''));
  });

  app.post('/api/sessions/delete', async (c) => {
    const { keys, onlyEmpty } = Deletion.parse(await c.req.json());
    const results: DeleteResult[] = [];
    for (const key of keys) {
      try {
        const account = await library.account(key.accountId);
        if (onlyEmpty && !(await library.session(key)).isEmpty) throw new Error('A sessão já tem respostas.');
        await deleteSessionIn(account, key.sessionId, options.isAlive);
        await store.removeSummary(key);
        results.push({ key, ok: true });
      } catch (error) {
        results.push({ key, ok: false, error: (error as Error).message });
      }
    }
    return c.json(results);
  });

  app.get(route, async (c) => c.json(await library.session(keyOf(c.req.param()))));

  app.patch(route, async (c) => {
    const key = keyOf(c.req.param());
    const { title } = Title.parse(await c.req.json());
    await renameSessionIn(await library.account(key.accountId), key.sessionId, title, options.isAlive);
    return c.json(await library.session(key));
  });

  app.get(`${route}/conversation`, async (c) => {
    const key = keyOf(c.req.param());
    return c.json(await readConversation(await library.account(key.accountId), key.sessionId));
  });

  app.post(`${route}/summary`, async (c) => {
    const key = keyOf(c.req.param());
    const account = await library.account(key.accountId);
    const { lastActivityAt } = await library.session(key);
    const text = await summarize(account, await readSearchItems(account, key.sessionId), options.run);
    await store.saveSummary(key, text, lastActivityAt ?? '');
    return c.json(await library.session(key));
  });

  app.all('/api/*', (c) => c.json({ error: 'Rota inexistente.' }, 404));
  if (!isNil(options.webDir)) app.get('*', staticFiles(options.webDir, options.key));

  return app;
}
