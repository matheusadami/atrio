import { isEqual } from 'lodash-es';
import { vi } from 'vitest';
import {
  applyFilters,
  filtersFromParams,
  totals,
  type Account,
  type ConversationItem,
  type SessionKey,
  type SessionRow,
} from '@atrio/core';

export const accounts: Account[] = [
  { id: 'claude', name: 'Padrão', configDir: '/h/.claude', isDefault: true, email: 'a@b.c' },
  { id: 'claude-work', name: 'Work', configDir: '/h/.claude-work', isDefault: false },
];

export const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

export const row = (n: number, over: Partial<SessionRow> = {}): SessionRow => ({
  accountId: 'claude',
  sessionId: id(n),
  title: `Session ${n}`,
  titleSource: 'ai',
  project: '/p/app',
  projectExists: true,
  folders: [{ path: '/p/app', folder: 'app', branch: 'main', recorded: false }],
  prs: [],
  models: ['claude-opus-5-6'],
  mainModel: 'claude-opus-5-6',
  lastActivityAt: `2026-01-0${n}T10:00:00.000Z`,
  cost: { usd: n, estimated: false },
  isOpen: false,
  isEmpty: false,
  unreadable: false,
  ...over,
});

export function fakeApi(initial: SessionRow[], conversation: ConversationItem[] = [], known: Account[] = accounts) {
  let sessions = initial;
  const requests: { method: string; path: string; body?: unknown }[] = [];
  let held = false;
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://atrio.test');
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ method, path: url.pathname, body });
    if (held) await new Promise(() => {});

    if (url.pathname.startsWith('/api/accounts')) return reply(known);
    if (isEqual(url.pathname, '/api/sessions/delete')) {
      const keys = (body as { keys: SessionKey[] }).keys;
      sessions = sessions.filter((s) => !keys.some((k) => isEqual(k.sessionId, s.sessionId)));
      return reply(keys.map((key) => ({ key, ok: true })));
    }
    if (isEqual(url.pathname, '/api/sessions')) {
      const filters = filtersFromParams(url.searchParams);
      const visible = applyFilters(sessions, filters, new Date());
      return reply({
        sessions: visible,
        totals: totals(visible),
        hiddenEmpty: filters.empty ? 0 : sessions.filter((s) => s.isEmpty).length,
        facets: { projects: ['/p/app'], branches: [], models: ['claude-opus-5-6'] },
      });
    }
    if (url.pathname.endsWith('/conversation')) return reply(conversation);
    const found = sessions.find((s) => url.pathname.includes(`${s.accountId}/${s.sessionId}`));
    if (!found) return reply({ error: 'Sessão não encontrada.' }, 404);
    if (isEqual(method, 'PATCH')) {
      found.title = (body as { title: string }).title;
      sessions = [...sessions];
    }
    return reply(found);
  });

  return {
    requests,
    hold: () => {
      held = true;
    },
  };
}
