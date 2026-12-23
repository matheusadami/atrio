import { compact, flatten, isEmpty, isEqual, isNil, sortBy, uniq } from 'lodash-es';
import {
  applyFilters,
  branchesOf,
  findSnippet,
  matchSession,
  totals,
  type Account,
  type Filters,
  type Session,
  type SessionKey,
  type SessionList,
  type SessionRow,
} from '@atrio/core';
import { discoverAccounts, readSearchIndex, readSessions } from '@atrio/claude-code';
import type { Store } from './store';

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} não encontrada.`);
    this.name = 'NotFoundError';
  }
}

export function createLibrary(home: string, store: Store, isAlive?: (pid: number) => boolean) {
  async function accounts(): Promise<Account[]> {
    const { names, extraDirs } = await store.settings();
    const found = await discoverAccounts(home, extraDirs);
    return found.map((account) => ({ ...account, name: names[account.id] ?? account.name }));
  }

  async function account(accountId: string): Promise<Account> {
    const found = (await accounts()).find((candidate) => isEqual(candidate.id, accountId));
    if (isNil(found)) throw new NotFoundError('Conta');
    return found;
  }

  async function allSessions(known: Account[]): Promise<{ sessions: Session[]; unreadable: string[] }> {
    const perAccount = await Promise.all(
      known.map((one) =>
        readSessions(one, isAlive).then(
          (sessions) => ({ account: one, sessions }),
          () => ({ account: one, sessions: undefined }),
        ),
      ),
    );
    const read = perAccount.filter((entry) => !isNil(entry.sessions));
    const sessions = flatten(compact(read.map((entry) => entry.sessions)));
    await store.pruneSummaries(read.map((entry) => entry.account.id), sessions);
    const summaryOf = await store.summaryLookup();
    return {
      sessions: sessions.map((session) => ({ ...session, summary: summaryOf(session) })),
      unreadable: perAccount.filter((entry) => isNil(entry.sessions)).map((entry) => entry.account.name),
    };
  }

  async function search(known: Account[], sessions: Session[], query: string): Promise<SessionRow[]> {
    const indexes = new Map(
      await Promise.all(
        known.map(async (one) => [one.id, await readSearchIndex(one).catch(() => new Map<string, never[]>())] as const),
      ),
    );
    return compact(
      sessions.map((session) => {
        const items = indexes.get(session.accountId)?.get(session.sessionId) ?? [];
        const fields = compact([
          session.title,
          session.summary?.text,
          session.project,
          ...session.folders.flatMap((folder) => [folder.folder, folder.worktree, folder.branch]),
          session.sessionId,
        ]);
        if (!matchSession(query, fields, items)) return;
        return { ...session, snippet: findSnippet(query, items) };
      }),
    );
  }

  async function list(filters: Filters, query: string): Promise<SessionList> {
    const known = await accounts();
    const { sessions: all, unreadable } = await allSessions(known);
    const matching = query.trim() ? await search(known, all, query) : all;
    const now = new Date();
    const visible = applyFilters(matching, filters, now);
    const uniqueSorted = (values: Session['project'][]) => sortBy(uniq(compact(values)));
    return {
      sessions: sortBy(visible, (session) => session.lastActivityAt ?? '').reverse(),
      totals: totals(visible),
      unreadableAccounts: unreadable,
      hiddenEmpty: filters.empty ? 0 : applyFilters(matching, { ...filters, empty: true }, now).length,
      facets: {
        projects: uniqueSorted(all.map((session) => session.project)),
        branches: uniqueSorted(flatten(all.map(branchesOf))),
        models: uniqueSorted(flatten(all.map((session) => session.models))),
      },
    };
  }

  async function session(key: SessionKey): Promise<Session> {
    const owner = await account(key.accountId);
    const { sessions, unreadable } = await allSessions([owner]);
    if (!isEmpty(unreadable)) throw new Error(`Não foi possível ler a conta ${owner.name}.`);
    const found = sessions.find((candidate) => isEqual(candidate.sessionId, key.sessionId));
    if (isNil(found)) throw new NotFoundError('Sessão');
    return found;
  }

  return { accounts, account, list, session };
}
