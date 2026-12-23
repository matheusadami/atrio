import { isNil } from 'lodash-es';
import type { Account, ConversationItem, DeleteResult, Session, SessionKey, SessionList } from '@atrio/core';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const key = document.querySelector<HTMLMetaElement>('meta[name="atrio-key"]')?.content ?? '';
  const response = await fetch(path, {
    method,
    headers: { 'x-atrio-key': key, 'content-type': 'application/json' },
    body: isNil(body) ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.error ?? 'O servidor não respondeu.', response.status, payload.code);
  return payload as T;
}

const sessionPath = ({ accountId, sessionId }: SessionKey): string => `/api/sessions/${accountId}/${sessionId}`;

export const api = {
  accounts: () => request<Account[]>('/api/accounts'),
  renameAccount: (id: string, name: string) => request<Account[]>(`/api/accounts/${id}`, 'PATCH', { name }),
  addAccountFolder: (folder: { dir: string; name: string }) => request<Account[]>('/api/accounts', 'POST', folder),
  removeAccount: (id: string) => request<Account[]>(`/api/accounts/${id}`, 'DELETE'),
  sessions: (search: string) => request<SessionList>(`/api/sessions?${search}`),
  session: (key: SessionKey) => request<Session>(sessionPath(key)),
  conversation: (key: SessionKey) => request<ConversationItem[]>(`${sessionPath(key)}/conversation`),
  rename: (key: SessionKey, title: string) => request<Session>(sessionPath(key), 'PATCH', { title }),
  summarize: (key: SessionKey) => request<Session>(`${sessionPath(key)}/summary`, 'POST'),
  remove: (keys: SessionKey[], onlyEmpty?: boolean) =>
    request<DeleteResult[]>('/api/sessions/delete', 'POST', { keys, onlyEmpty }),
};
