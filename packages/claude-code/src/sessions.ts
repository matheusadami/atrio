import { stat } from 'node:fs/promises';
import { isNil } from 'lodash-es';
import type { Account, Session, TextItem } from '@atrio/core';
import { createFileCache } from './cache';
import { resolveFolders } from './folders';
import { readLines } from './lines';
import { openSessionIds, processAlive } from './openSessions';
import { findSessionFiles, listSessionFiles, type SessionFiles } from './sessionFiles';
import { summarizeTranscript, unreadableData, type Transcript } from './transcript';

const transcriptCache = createFileCache<Transcript>();

async function parseTranscript({ main, subagents }: SessionFiles): Promise<Transcript> {
  try {
    const lines = await readLines(main.path);
    const nested = await Promise.all(subagents.map((file) => readLines(file.path).catch(() => [])));
    return summarizeTranscript(lines, nested.flat());
  } catch {
    return { items: [], directories: [], data: unreadableData(new Date(main.mtimeMs).toISOString()) };
  }
}

function readCachedTranscript(files: SessionFiles): Promise<Transcript> {
  const signature = [files.main, ...files.subagents].map((f) => `${f.path}:${f.mtimeMs}:${f.size}`).join('|');
  return transcriptCache(files.main.path, signature, () => parseTranscript(files));
}

async function isDirectory(path?: string): Promise<boolean> {
  if (isNil(path)) return false;
  return stat(path).then(
    (found) => found.isDirectory(),
    () => false,
  );
}

export async function readSessions(account: Account, isAlive = processAlive): Promise<Session[]> {
  const open = await openSessionIds(account.configDir, isAlive);
  return Promise.all(
    (await listSessionFiles(account)).map(async (files) => {
      const { data, directories } = await readCachedTranscript(files);
      return {
        ...data,
        accountId: account.id,
        sessionId: files.sessionId,
        projectExists: await isDirectory(data.project),
        folders: await resolveFolders(directories, data.project),
        isOpen: open.has(files.sessionId),
      };
    }),
  );
}

export async function readSearchItems(account: Account, sessionId: string): Promise<TextItem[]> {
  return (await readCachedTranscript(await findSessionFiles(account, sessionId))).items;
}

/** Textos de todas as sessões da conta, listando o disco uma única vez. */
export async function readSearchIndex(account: Account): Promise<Map<string, TextItem[]>> {
  const entries = await Promise.all(
    (await listSessionFiles(account)).map(
      async (files) => [files.sessionId, (await readCachedTranscript(files)).items] as const,
    ),
  );
  return new Map(entries);
}
