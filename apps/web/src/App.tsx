import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { FolderPlus, Trash2, X } from 'lucide-react';
import { includes, isEmpty, isEqual, isNil, omit, some, sumBy, without } from 'lodash-es';
import { filtersToParams, type Filters, type SessionKey, type SessionRow } from '@atrio/core';
import { accountColor } from './accountColors';
import { ApiError, api } from './api';
import { Estimated, FolderChip, Live, Ticker } from './components/parts';
import { Button } from './components/ui/button';
import { TooltipProvider } from './components/ui/tooltip';
import { AccountsDialog } from './features/accounts/AccountsDialog';
import { CommandPalette } from './features/actions/CommandPalette';
import { DeleteDialog, type Target } from './features/actions/DeleteDialog';
import { DetailScreen } from './features/detail/DetailScreen';
import { FilterBar } from './features/filters/FilterBar';
import { Footer } from './features/home/Footer';
import { Header, ThemeButton } from './features/home/Header';
import { SessionList, keyId, sortSessions } from './features/home/SessionList';
import { Week } from './features/home/Week';
import { formatDuration, formatTokens, formatUsd, plural } from './format';
import { useUrlState } from './urlState';
import { useTheme } from './useTheme';

const NO_FACETS = { projects: [], branches: [], models: [] };
const spring = { type: 'spring', stiffness: 380, damping: 34 } as const;
const formatCount = (count?: number) => (isNil(count) ? '—' : String(Math.round(count)));
const formatWorkTime = (ms?: number) => formatDuration(isNil(ms) ? undefined : Math.round(ms));

const isStaleKey = (error: unknown) => error instanceof ApiError && isEqual(error.code, 'stale_key');
const toTarget = ({ accountId, sessionId, title }: SessionRow | Target): Target => ({ accountId, sessionId, title });

function queryString(filters: Filters, query: string): string {
  const params = filtersToParams(filters);
  if (query) params.set('q', query);
  return params.toString();
}

function useSessions(search: string) {
  return useQuery({ queryKey: ['sessions', search], queryFn: () => api.sessions(search), placeholderData: keepPreviousData });
}

function Screen() {
  const url = useUrlState();
  const theme = useTheme();
  const [checked, setChecked] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<Target[]>([]);
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [targetId, setTargetId] = useState<string>();
  const [managing, setManaging] = useState(false);
  const [linking, setLinking] = useState(false);
  const [commands, setCommands] = useState(false);
  const scrolled = useRef(0);

  const accounts = useQuery({ queryKey: ['accounts'], queryFn: api.accounts });
  const list = useSessions(queryString(url.filters, url.query));
  const anyDay = useSessions(queryString(omit(url.filters, 'period', 'from', 'to'), url.query));

  const known = accounts.data ?? [];
  const sessions = sortSessions(list.data?.sessions ?? [], url.sort);
  const chosen = sessions.filter((session) => includes(checked, keyId(session)));
  const open = sessions.filter((session) => session.isOpen);
  const day = isEqual(url.filters.period, 'custom') && isEqual(url.filters.from, url.filters.to) ? url.filters.from : undefined;
  const durations = sessions.flatMap((session) => (isNil(session.durationMs) ? [] : [session.durationMs]));
  const error = list.error ?? accounts.error;
  const detail = url.selected;

  useLayoutEffect(() => {
    window.scrollTo(0, detail ? 0 : scrolled.current);
  }, [isNil(detail)]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isEqual(event.key, 'k') || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setCommands((shown) => !shown);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openSession = (key: SessionKey, itemId?: string) => {
    if (isNil(detail)) scrolled.current = window.scrollY;
    setTargetId(itemId);
    url.select(key);
  };

  const closeSession = useCallback(() => {
    setTargetId(undefined);
    url.closeSelected();
  }, [url]);

  const step = (by: number) => {
    if (isNil(detail) || isEmpty(sessions)) return;
    const at = sessions.findIndex((session) => isEqual(keyId(session), keyId(detail)));
    const next = sessions[(Math.max(0, at) + by + sessions.length) % sessions.length];
    if (next) openSession(next);
  };

  const closeDeletion = (deleted: SessionKey[]) => {
    const gone = deleted.map(keyId);
    setChecked((current) => current.filter((id) => !includes(gone, id)));
    if (detail && includes(gone, keyId(detail))) closeSession();
    setDeleting([]);
    setOnlyEmpty(false);
  };

  if (isStaleKey(list.error) || isStaleKey(accounts.error)) {
    return (
      <div className="grid h-dvh place-content-center gap-3 text-center">
        <p>O Atrio reiniciou. Recarregue a página para continuar.</p>
        <Button className="mx-auto" onClick={() => window.location.reload()}>
          Recarregar
        </Button>
      </div>
    );
  }

  const themeButton = <ThemeButton dark={theme.dark} onToggle={theme.toggle} />;
  const noAccounts = !isNil(accounts.data) && isEmpty(accounts.data);
  const forgetAccount = (accountId: string) => {
    if (includes(url.filters.accounts, accountId)) url.setFilters({ ...url.filters, accounts: without(url.filters.accounts, accountId) });
    setChecked((current) => current.filter((id) => !id.startsWith(`${accountId}/`)));
  };
  const closeAccounts = () => {
    setManaging(false);
    setLinking(false);
  };

  return (
    <div className="relative isolate min-h-dvh">
      {detail ? null : (
        <div className="skylight" aria-hidden>
          <i />
          <i />
        </div>
      )}

      <div hidden={!isNil(detail)} className="pb-32">
        <Header
          accounts={known}
          selected={url.filters.accounts ?? []}
          fetching={list.isFetching}
          themeButton={themeButton}
          onSelect={(ids) => url.setFilters({ ...url.filters, accounts: ids })}
          onManage={() => setManaging(true)}
          onRefresh={() => {
            void accounts.refetch();
            void list.refetch();
            void anyDay.refetch();
          }}
          onCommands={() => setCommands(true)}
        />
        <main className="mx-auto max-w-[84rem] px-4 lg:px-8">
          <section aria-label="Totais" className="grid grid-cols-1 items-end gap-8 pt-8 pb-7 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
              <h2 className="text-sm text-muted-foreground">Sessões listadas</h2>
              <p className="mt-1 font-display text-4xl font-semibold tracking-tight">
                <Ticker value={list.data?.totals.usd} format={formatUsd} />
              </p>
              <p className="flex items-center gap-1.5 text-muted-foreground">
                equivalente em API {list.data?.totals.estimated ? <Estimated /> : null}
              </p>
              <dl className="mt-4 flex gap-6 text-xs">
                {[
                  { label: 'sessões', value: list.data?.totals.count, format: formatCount },
                  { label: 'tokens', value: list.data?.totals.tokens, format: formatTokens },
                  { label: 'de trabalho', value: isEmpty(durations) ? undefined : sumBy(durations), format: formatWorkTime },
                ].map((total) => (
                  <div key={total.label} className="flex flex-col-reverse">
                    <dt className="text-muted-foreground">{total.label}</dt>
                    <dd className="font-display text-lg font-semibold">
                      <Ticker value={total.value} format={total.format} />
                    </dd>
                  </div>
                ))}
              </dl>
            </motion.div>
            <Week
              sessions={anyDay.data?.sessions ?? []}
              accounts={known}
              day={day}
              onDay={(next) =>
                url.setFilters(isNil(next) ? omit(url.filters, 'period', 'from', 'to') : { ...url.filters, period: 'custom', from: next, to: next })
              }
              onOpen={openSession}
            />
          </section>

          {isEmpty(open) ? null : (
            <section aria-label="Abertas agora">
              <h2 className="mb-2 font-display text-base font-semibold">Abertas agora</h2>
              <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pt-1 pb-6">
                {open.map((session, i) => (
                  <motion.div
                    key={keyId(session)}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 + i * 0.08, ...spring }}
                    whileHover={{ y: -3 }}
                    className="relative min-w-64 flex-1 snap-start rounded-xl border bg-card p-3 shadow-lift"
                  >
                    <div className="flex items-center gap-2">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: accountColor(known, session.accountId) }} aria-hidden />
                      <button
                        type="button"
                        aria-label={`Abrir ${session.title}`}
                        onClick={() => openSession(session)}
                        className="min-w-0 truncate text-left font-display text-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring"
                      >
                        {session.title}
                      </button>
                      <span className="ml-auto">
                        <Live />
                      </span>
                    </div>
                    <div className="my-2 flex min-w-0">{session.folders.slice(0, 1).map((folder) => <FolderChip key={folder.path} folder={folder} />)}</div>
                    <p className="flex justify-between text-xs text-muted-foreground">
                      {formatDuration(session.durationMs)}
                      <strong className="text-foreground">{formatUsd(session.cost.usd)}</strong>
                    </p>
                  </motion.div>
                ))}
              </div>
            </section>
          )}

          <section aria-label="Sessões">
            <FilterBar
              filters={url.filters}
              facets={list.data?.facets ?? NO_FACETS}
              accounts={known}
              query={url.query}
              sort={url.sort}
              onSearch={url.setQuery}
              onSort={url.setSort}
              onChange={url.setFilters}
            />
            {error ? (
              <p role="alert" className="mt-4 text-destructive">
                Não foi possível ler as sessões: {error.message}
              </p>
            ) : null}
            {isEmpty(list.data?.unreadableAccounts) ? null : (
              <p role="alert" className="mt-4 text-destructive">
                Não foi possível ler: {list.data?.unreadableAccounts.join(', ')}.
              </p>
            )}
            {list.isPending && !error ? (
              <div role="status" aria-label="Carregando" className="mt-6 space-y-2">
                {[1, 2, 3, 4, 5].map((line) => (
                  <div key={line} className="h-14 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
                ))}
              </div>
            ) : null}
            {list.data && isEmpty(sessions) ? (
              <div className="flex flex-col items-center gap-2 py-20 text-center">
                <p className="font-display text-lg">
                  {noAccounts ? 'Nenhuma conta do Claude Code vinculada' : 'Nenhuma sessão corresponde à busca e aos filtros.'}
                </p>
                {noAccounts ? (
                  <>
                    <p className="max-w-md text-muted-foreground">
                      Não há sessões na pasta padrão, <code className="font-mono">~/.claude</code>. Vincule a pasta de outra conta para ver as
                      sessões dela.
                    </p>
                    <Button className="mt-3" onClick={() => setLinking(true)}>
                      <FolderPlus /> Vincular conta
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
            <SessionList sessions={sessions} accounts={known} sort={url.sort} checked={checked} onCheck={setChecked} onOpen={openSession} />
          </section>
        </main>
        {isNil(list.data) ? null : (
          <Footer
            count={list.data.totals.count}
            hiddenEmpty={list.data.hiddenEmpty}
            showingEmpty={url.filters.empty ?? false}
            loading={list.isPlaceholderData}
            onShowEmpty={() => url.setFilters({ ...url.filters, empty: true })}
            onDeleteAllEmpty={() => {
              setOnlyEmpty(true);
              setDeleting(sessions.filter((session) => session.isEmpty && !session.isOpen).map(toTarget));
            }}
          />
        )}

        <AnimatePresence>
          {isEmpty(chosen) ? null : (
            <motion.div
              initial={{ y: 90, opacity: 0, x: '-50%' }}
              animate={{ y: 0, opacity: 1, x: '-50%' }}
              exit={{ y: 90, opacity: 0, x: '-50%' }}
              transition={spring}
              className="fixed bottom-6 left-1/2 z-30 flex items-center gap-3 rounded-full bg-foreground py-2 pr-2 pl-5 whitespace-nowrap text-background shadow-2xl"
            >
              <span className="font-medium">{plural(chosen.length, 'selecionada', 'selecionadas')}</span>
              <Button
                className="rounded-full bg-destructive text-white hover:bg-destructive/90"
                disabled={some(chosen, 'isOpen')}
                title={some(chosen, 'isOpen') ? 'Há sessões abertas na seleção' : undefined}
                onClick={() => setDeleting(chosen.map(toTarget))}
              >
                <Trash2 /> Apagar
              </Button>
              <Button variant="ghost" size="icon" aria-label="Limpar seleção" className="rounded-full" onClick={() => setChecked([])}>
                <X />
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {detail ? (
        <DetailScreen
          key={keyId(detail)}
          sessionKey={detail}
          accounts={known}
          targetId={targetId}
          query={url.query}
          tools={themeButton}
          onClose={closeSession}
          onStep={step}
          onDelete={(session) => setDeleting([toTarget(session)])}
        />
      ) : null}

      <CommandPalette open={commands} sessions={sessions} accounts={known} onOpenChange={setCommands} onOpen={openSession} />
      {managing || linking ? <AccountsDialog accounts={known} startAdding={linking} onRemoved={forgetAccount} onClose={closeAccounts} /> : null}
      {isEmpty(deleting) ? null : <DeleteDialog targets={deleting} onlyEmpty={onlyEmpty || undefined} onClose={closeDeletion} />}
    </div>
  );
}

export function App() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 1,
            retryDelay: 500,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <Screen />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
