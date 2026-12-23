import { useCallback, useEffect, useState } from 'react';
import { first, isEmpty, isEqual, isNil } from 'lodash-es';
import { FILTER_KEYS, filtersFromParams, filtersToParams, type Filters, type SessionKey } from '@atrio/core';

export type SortKey = 'activity' | 'cost' | 'tokens' | 'duration';

const SORT_KEYS: SortKey[] = ['activity', 'cost', 'tokens', 'duration'];

export function useUrlState() {
  const [search, setSearch] = useState(() => window.location.search);
  const params = new URLSearchParams(search);

  useEffect(() => {
    const readLocation = () => setSearch(window.location.search);
    window.addEventListener('popstate', readLocation);
    return () => window.removeEventListener('popstate', readLocation);
  }, []);

  const change = useCallback((edit: (next: URLSearchParams) => void, method: 'push' | 'replace' = 'replace') => {
    const next = new URLSearchParams(window.location.search);
    edit(next);
    const written = isEmpty(next.toString()) ? '' : `?${next}`;
    const url = `${window.location.pathname}${written}`;
    if (isEqual(method, 'push')) window.history.pushState({ session: true }, '', url);
    else window.history.replaceState(window.history.state, '', url);
    setSearch(written);
  }, []);

  const setText = useCallback(
    (name: string, value?: string) => change((next) => (value ? next.set(name, value) : next.delete(name))),
    [change],
  );

  const setFilters = (filters: Filters) =>
    change((next) => {
      FILTER_KEYS.forEach((key) => next.delete(key));
      filtersToParams(filters).forEach((value, key) => next.append(key, value));
    });

  const [accountId, sessionId] = (params.get('s') ?? '').split('/');
  const selected: SessionKey[] = accountId && sessionId ? [{ accountId, sessionId }] : [];

  /** Abrir a primeira sessão entra no histórico, para o voltar do navegador retornar à lista. */
  const select = (key: SessionKey) => {
    const opening = isEmpty(new URLSearchParams(window.location.search).get('s'));
    change((next) => next.set('s', `${key.accountId}/${key.sessionId}`), opening ? 'push' : 'replace');
  };

  const closeSelected = () => {
    if (!isNil(window.history.state?.session)) return window.history.back();
    setText('s');
  };

  return {
    filters: filtersFromParams(params),
    query: params.get('q') ?? '',
    sort: SORT_KEYS.find((key) => isEqual(key, params.get('sort'))) ?? 'activity',
    selected: first(selected),
    setFilters,
    setQuery: useCallback((query: string) => setText('q', query), [setText]),
    setSort: (sort: SortKey) => setText('sort', sort),
    select,
    closeSelected,
  };
}
