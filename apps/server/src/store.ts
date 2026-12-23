import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { first, includes, isEqual, isNil, omit, pickBy, uniq, without } from 'lodash-es';
import { z } from 'zod';
import type { Session, SessionKey, Summary } from '@atrio/core';

const Settings = z.object({ names: z.record(z.string(), z.string()), extraDirs: z.array(z.string()) });
export type Settings = z.infer<typeof Settings>;

const Summaries = z.record(z.string(), z.object({ text: z.string(), lastActivityAt: z.string() }));
type Summaries = z.infer<typeof Summaries>;

const keyOf = ({ accountId, sessionId }: SessionKey): string => `${accountId}/${sessionId}`;

export function createStore(dir: string) {
  let queue: Promise<unknown> = Promise.resolve();

  async function readDocument<T>(file: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
    try {
      return schema.parse(JSON.parse(await readFile(join(dir, file), 'utf8')));
    } catch (error) {
      if (isEqual((error as NodeJS.ErrnoException).code, 'ENOENT')) return fallback;
      throw new Error(`Não foi possível ler ${join(dir, file)}`, { cause: error });
    }
  }

  /** As escritas são enfileiradas para que duas ações simultâneas não se sobrescrevam. */
  function updateDocument<T>(file: string, schema: z.ZodType<T>, fallback: T, change: (current: T) => T) {
    const next = queue.then(async () => {
      const updated = change(await readDocument(file, schema, fallback));
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temporary = join(dir, `${file}.tmp`);
      await writeFile(temporary, JSON.stringify(updated, null, 2), { mode: 0o600 });
      await rename(temporary, join(dir, file));
    });
    queue = next.catch(() => {});
    return next;
  }

  const defaults: Settings = { names: {}, extraDirs: [] };
  const updateSettings = (change: (current: Settings) => Settings) =>
    updateDocument('settings.json', Settings, defaults, change);
  const updateSummaries = (change: (current: Summaries) => Summaries) =>
    updateDocument('summaries.json', Summaries, {}, change);

  return {
    settings: () => readDocument('settings.json', Settings, defaults),
    renameAccount: (accountId: string, name: string) =>
      updateSettings((current) => ({ ...current, names: { ...current.names, [accountId]: name } })),
    addAccount: (path: string, accountId: string, name: string) =>
      updateSettings((current) => ({
        names: { ...current.names, [accountId]: name },
        extraDirs: uniq([...current.extraDirs, path]),
      })),
    /** Os nomes são regravados porque o ID de uma pasta homônima muda quando outra sai da lista. */
    removeAccount: (path: string, names: Settings['names']) =>
      updateSettings((current) => ({ names, extraDirs: without(current.extraDirs, path) })),
    saveSummary: (key: SessionKey, text: string, lastActivityAt: string) =>
      updateSummaries((current) => ({ ...current, [keyOf(key)]: { text, lastActivityAt } })),
    removeSummary: (key: SessionKey) => updateSummaries((current) => omit(current, keyOf(key))),
    /** Só descarta resumos de contas lidas agora: uma conta inacessível não perde nada. */
    pruneSummaries: (readAccountIds: string[], existing: SessionKey[]) => {
      const alive = new Set(existing.map(keyOf));
      return updateSummaries((current) =>
        pickBy(current, (_, key) => alive.has(key) || !includes(readAccountIds, first(key.split('/')))),
      );
    },
    summaryLookup: async () => {
      const saved = await readDocument('summaries.json', Summaries, {});
      return (session: Session) => {
        const found = saved[keyOf(session)];
        if (isNil(found)) return;
        const summary: Summary = {
          text: found.text,
          outdated: !isEqual(found.lastActivityAt, session.lastActivityAt ?? ''),
        };
        return summary;
      };
    },
  };
}

export type Store = ReturnType<typeof createStore>;
