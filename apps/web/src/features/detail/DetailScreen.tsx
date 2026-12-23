import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { isEmpty, isEqual, isNil } from 'lodash-es';
import { parseSummary, type Account, type Session, type SessionKey } from '@atrio/core';
import { accountColor, accountName } from '../../accountColors';
import { api } from '../../api';
import { resumeCommand } from '../../command';
import { CopyButton, FolderChip, InlineEdit, Live, PullRequestChip } from '../../components/parts';
import { Button } from '../../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { formatDay, formatTime } from '../../format';
import { useMedia } from '../../useMedia';
import { Conversation } from '../conversation/Conversation';
import { Numbers } from './Numbers';
import { SummaryPanel } from './SummaryPanel';

interface Props {
  sessionKey: SessionKey;
  accounts: Account[];
  targetId?: string;
  query: string;
  tools: ReactNode;
  onClose: () => void;
  onStep: (by: number) => void;
  onDelete: (session: Session) => void;
}

const PANEL = 'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-lift';
const PANEL_HEADER = 'flex h-11 shrink-0 items-center justify-between border-b px-4';

const summaryAsText = (text: string): string =>
  parseSummary(text)
    .map((section) => [section.title, ...section.items.map((item) => (section.title ? `- ${item}` : item))].filter(Boolean).join('\n'))
    .join('\n\n');

function Body({ session, accounts, targetId, query, tools, onClose, onStep, onDelete }: Omit<Props, 'sessionKey'> & { session: Session }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(isNil(targetId) && !isNil(session.summary) ? 'summary' : 'conversation');
  const wide = useMedia('(min-width: 1280px)');
  const medium = useMedia('(min-width: 1024px)');
  const key = { accountId: session.accountId, sessionId: session.sessionId };
  const shownTab = medium && isEqual(tab, 'numbers') ? 'summary' : tab;
  const conversation = useQuery({
    queryKey: ['conversation', key.accountId, key.sessionId],
    queryFn: () => api.conversation(key),
    enabled: wide || isEqual(shownTab, 'conversation'),
  });
  const refresh = () => client.invalidateQueries();
  const rename = useMutation({ mutationFn: (title: string) => api.rename(key, title), onSuccess: refresh });
  const generate = useMutation({ mutationFn: () => api.summarize(key), onSuccess: refresh });
  const account = accounts.find((candidate) => isEqual(candidate.id, session.accountId));
  const name = accountName(accounts, session.accountId);
  const command = isNil(account) ? undefined : resumeCommand(session, account);

  const summary = (
    <SummaryPanel session={session} account={name} pending={generate.isPending} error={generate.error?.message} onGenerate={() => generate.mutate()} />
  );
  const copySummary = isNil(session.summary) ? null : <CopyButton variant="ghost" text={summaryAsText(session.summary.text)} label="Copiar resumo" hint="Copiar resumo" />;
  const chat = conversation.error ? (
    <p role="alert" className="p-4 text-destructive">
      {conversation.error.message}
    </p>
  ) : conversation.data ? (
    <Conversation items={conversation.data} targetId={targetId} query={query} />
  ) : (
    <p className="p-4 text-muted-foreground">Carregando conversa…</p>
  );
  const numbers = <Numbers session={session} account={name} accountColor={accountColor(accounts, session.accountId)} />;

  return (
    <motion.main
      aria-label="Detalhe da sessão"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="flex h-dvh flex-col gap-3 p-3 lg:px-6"
    >
      <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <Button variant="outline" className="h-9 rounded-full px-3" onClick={onClose}>
          <ArrowLeft /> Sessões
        </Button>
        <div className="min-w-0 flex-1 max-md:order-last max-md:basis-full">
          {editing ? (
            <InlineEdit
              label="Nome da sessão"
              initial={session.title}
              onSave={(title) => {
                rename.mutate(title);
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <h1 className="font-display text-xl leading-tight font-semibold tracking-tight break-words">{session.title}</h1>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="size-2 rounded-full" style={{ background: accountColor(accounts, session.accountId) }} aria-hidden />
            {name} · {formatDay(session.lastActivityAt)} {formatTime(session.lastActivityAt)}
            {session.isOpen ? (
              <span className="flex items-center gap-1.5 font-medium text-live">
                <Live /> Aberta
              </span>
            ) : null}
            <ul aria-label="Pastas e branches" className="flex max-h-14 min-w-0 basis-full flex-wrap gap-1.5 overflow-y-auto">
              {session.folders.map((folder) => (
                <li key={folder.path} className="flex max-w-full min-w-0">
                  <FolderChip folder={folder} />
                </li>
              ))}
            </ul>
          </div>
          {isEmpty(session.prs) ? null : (
            <ul aria-label="Pull requests vinculados" className="mt-1.5 flex max-h-14 flex-wrap gap-1.5 overflow-y-auto">
              {session.prs.map((pr) => (
                <li key={pr.url} className="flex max-w-full min-w-0">
                  <PullRequestChip pr={pr} />
                </li>
              ))}
            </ul>
          )}
          {session.isOpen ? <p className="mt-1.5 text-xs text-muted-foreground">Para renomear, use /rename dentro da sessão.</p> : null}
          {session.projectExists ? null : (
            <p className="mt-1.5 text-xs font-medium text-tangerine-ink">
              {session.project ? 'A pasta do projeto não existe mais, use o ID.' : 'Sessão sem pasta de projeto, use o ID.'}
            </p>
          )}
          {rename.error ? (
            <p role="alert" className="mt-1.5 text-destructive">
              {rename.error.message}
            </p>
          ) : null}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {isNil(command) ? null : (
            <CopyButton variant="default" text={command} label="Copiar comando">
              Copiar comando
            </CopyButton>
          )}
          <CopyButton text={session.sessionId} label="Copiar ID">
            Copiar ID
          </CopyButton>
          <Button variant="ghost" disabled={session.isOpen} aria-label="Renomear" title="Renomear" onClick={() => setEditing(true)}>
            <Pencil />
            <span className="max-lg:hidden">Renomear</span>
          </Button>
          <Button variant="ghost" className="text-destructive" disabled={session.isOpen} aria-label="Apagar" title="Apagar" onClick={() => onDelete(session)}>
            <Trash2 />
            <span className="max-lg:hidden">Apagar</span>
          </Button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <Button variant="ghost" size="icon-sm" aria-label="Sessão anterior" onClick={() => onStep(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Próxima sessão" onClick={() => onStep(1)}>
            <ChevronRight />
          </Button>
          <span className="max-sm:hidden">{tools}</span>
        </div>
      </header>

      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(22rem,2fr)_minmax(0,3fr)_17.5rem] grid-rows-1 gap-3">
          <section aria-label="Resumo" className={PANEL}>
            <div className={PANEL_HEADER}>
              <h2 className="font-display text-sm font-semibold">Resumo</h2>
              {copySummary}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{summary}</div>
          </section>
          <section aria-label="Conversa" className={PANEL}>
            <div className={PANEL_HEADER}>
              <h2 className="font-display text-sm font-semibold">Conversa</h2>
            </div>
            <div className="min-h-0 flex-1">{chat}</div>
          </section>
          <aside aria-label="Números da sessão" className={`${PANEL} overflow-y-auto p-4`}>
            {numbers}
          </aside>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-1 gap-3 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
          <Tabs value={shownTab} onValueChange={(value) => setTab(String(value))} className={`${PANEL} gap-0`}>
            <TabsList variant="line" className="w-full justify-start border-b px-3">
              <TabsTrigger value="summary" className="flex-none px-2 text-[13px]">Resumo</TabsTrigger>
              <TabsTrigger value="conversation" className="flex-none px-2 text-[13px]">Conversa</TabsTrigger>
              {medium ? null : <TabsTrigger value="numbers" className="flex-none px-2 text-[13px]">Números</TabsTrigger>}
            </TabsList>
            <TabsContent value="summary" className="min-h-0 overflow-y-auto p-4">
              <div className="flex justify-end">{copySummary}</div>
              {summary}
            </TabsContent>
            <TabsContent value="conversation" className="min-h-0">{chat}</TabsContent>
            <TabsContent value="numbers" className="min-h-0 overflow-y-auto p-4">{numbers}</TabsContent>
          </Tabs>
          {medium ? (
            <aside aria-label="Números da sessão" className={`${PANEL} overflow-y-auto p-4`}>
              {numbers}
            </aside>
          ) : null}
        </div>
      )}
    </motion.main>
  );
}

export function DetailScreen({ sessionKey, ...rest }: Props) {
  const session = useQuery({
    queryKey: ['session', sessionKey.accountId, sessionKey.sessionId],
    queryFn: () => api.session(sessionKey),
  });
  const { onClose, onStep } = rest;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input, textarea, [role=dialog], [role=menu], [role=tablist]')) return;
      if (event.key.startsWith('Esc')) onClose();
      if (isEqual(event.key, 'ArrowRight') || isEqual(event.key, 'j')) onStep(1);
      if (isEqual(event.key, 'ArrowLeft') || isEqual(event.key, 'k')) onStep(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (session.data) {
    return <Body key={`${sessionKey.accountId}/${sessionKey.sessionId}-${rest.targetId ?? ''}`} session={session.data} {...rest} />;
  }
  return (
    <main aria-label="Detalhe da sessão" className="grid h-dvh place-content-center gap-3 text-center">
      {session.error ? (
        <>
          <p role="alert">{isEqual((session.error as { status?: number }).status, 404) ? 'Esta sessão não existe mais.' : session.error.message}</p>
          <Button className="mx-auto" onClick={onClose}>
            Voltar
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground">Carregando…</p>
      )}
    </main>
  );
}
