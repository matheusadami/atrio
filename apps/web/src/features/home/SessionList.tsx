import { motion } from 'motion/react';
import { GitPullRequest, TriangleAlert } from 'lucide-react';
import { first, groupBy, includes, isEmpty, isEqual, isNil, max, sortBy, sumBy } from 'lodash-es';
import { tokenCount, type Account, type SessionKey, type SessionRow } from '@atrio/core';
import { accountColor, accountName } from '../../accountColors';
import { resumeCommand } from '../../command';
import { CopyButton, Estimated, FolderChip, Live, PullRequestChip } from '../../components/parts';
import { Checkbox } from '../../components/ui/checkbox';
import { formatDay, formatDuration, formatModel, formatTime, formatTokens, formatUsd } from '../../format';
import type { SortKey } from '../../urlState';

const spring = { type: 'spring', stiffness: 380, damping: 34 } as const;

export const keyId = ({ accountId, sessionId }: SessionKey): string => `${accountId}/${sessionId}`;

const tokensOf = (session: SessionRow) => (isNil(session.usage) ? undefined : tokenCount(session.usage));

const SORT_VALUE: Record<SortKey, (session: SessionRow) => number | string> = {
  activity: (session) => session.lastActivityAt ?? '',
  cost: (session) => session.cost.usd ?? -1,
  tokens: (session) => tokensOf(session) ?? -1,
  duration: (session) => session.durationMs ?? -1,
};

const SORT_TITLE: Record<SortKey, string> = { activity: '', cost: 'Maior custo', tokens: 'Mais tokens', duration: 'Maior duração' };

export const sortSessions = (sessions: SessionRow[], sort: SortKey): SessionRow[] =>
  sortBy(sessions, SORT_VALUE[sort]).reverse();

interface Props {
  sessions: SessionRow[];
  accounts: Account[];
  sort: SortKey;
  checked: string[];
  onCheck: (ids: string[]) => void;
  onOpen: (session: SessionKey, itemId?: string) => void;
}

interface CardProps extends Omit<Props, 'sessions' | 'sort'> {
  session: SessionRow;
  highest: number;
  order: number;
}

function SessionCard({ session, accounts, checked, highest, order, onCheck, onOpen }: CardProps) {
  const id = keyId(session);
  const picked = includes(checked, id);
  const color = accountColor(accounts, session.accountId);
  const account = accounts.find((candidate) => isEqual(candidate.id, session.accountId));
  const command = isNil(account) ? undefined : resumeCommand(session, account);
  const folder = first(session.folders);
  const others = session.folders.slice(1);
  const { snippet } = session;
  return (
    <motion.li
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ ...spring, delay: Math.min(order, 6) * 0.04 }}
      className={`group relative flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 transition-[border-color,box-shadow] hover:border-primary/50 hover:shadow-lift ${picked ? 'border-primary bg-primary/8' : ''}`}
    >
      <div className="relative z-[1] grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in oklch, ${color} 16%, transparent)` }}>
        <span className={`size-2.5 rounded-full transition-opacity group-focus-within:opacity-0 group-hover:opacity-0 max-sm:hidden ${picked ? 'opacity-0' : ''}`} style={{ background: color }} aria-hidden />
        <Checkbox
          aria-label={`Selecionar ${session.title}`}
          checked={picked}
          onCheckedChange={(next) => onCheck(next ? [...checked, id] : checked.filter((other) => !isEqual(other, id)))}
          className={`absolute size-5 bg-card transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${picked ? '' : 'sm:opacity-0'}`}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpen(session)}
            className="truncate text-left font-display text-sm font-semibold outline-none max-sm:line-clamp-2 max-sm:leading-tight max-sm:whitespace-normal after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring"
          >
            {session.title}
          </button>
          {session.isOpen ? <Live /> : null}
          {session.unreadable ? (
            <span className="flex items-center gap-1 text-xs font-medium text-destructive">
              <TriangleAlert className="size-3" aria-hidden /> Ilegível
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
          {isNil(folder) ? null : <FolderChip folder={folder} />}
          {isEmpty(others) ? null : (
            <button
              type="button"
              onClick={() => onOpen(session)}
              title={others.map((other) => `${other.folder} (${other.branch ?? '—'})`).join(', ')}
              className="relative z-[1] rounded-md border bg-card px-1.5 font-mono text-[11px] leading-5 text-muted-foreground hover:text-foreground"
            >
              +{others.length}
            </button>
          )}
          {session.prs.length > 1 ? (
            <button
              type="button"
              onClick={() => onOpen(session)}
              title={session.prs.map((pr) => `${pr.repo} #${pr.number ?? '—'}`).join(', ')}
              className="relative z-[1] flex items-center gap-1 rounded-md border bg-card px-1.5 font-mono text-[11px] leading-5 font-semibold text-live hover:bg-live/10"
            >
              <GitPullRequest className="size-3" aria-hidden />
              {session.prs.length} PRs
            </button>
          ) : (
            session.prs.map((pr) => <PullRequestChip key={pr.url} pr={pr} />)
          )}
          <span className="truncate text-xs text-muted-foreground max-sm:hidden">
            {accountName(accounts, session.accountId)} · {formatModel(session.mainModel)} · {formatTime(session.lastActivityAt) || '—'}
          </span>
        </div>
        {isNil(snippet) ? null : (
          <button
            type="button"
            onClick={() => onOpen(session, snippet.itemId)}
            className="relative z-[1] mt-1 block w-full truncate text-left text-xs text-muted-foreground"
          >
            {snippet.before}
            <mark className="rounded bg-primary/18 px-0.5 font-medium text-foreground">{snippet.match}</mark>
            {snippet.after}
          </button>
        )}
      </div>
      <div className="relative z-[1] flex shrink-0 gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:hidden">
        <CopyButton variant="ghost" text={session.sessionId} label={`Copiar ID de ${session.title}`} hint="Copiar ID" />
        {isNil(command) ? null : <CopyButton text={command} label={`Copiar comando de ${session.title}`} hint="Copiar comando" />}
      </div>
      <div className="w-24 shrink-0 text-right whitespace-nowrap max-xl:hidden">
        <div className="text-[13px] font-medium">{formatTokens(tokensOf(session))}</div>
        <div className="text-[11px] text-muted-foreground">tokens</div>
      </div>
      <div className="w-28 shrink-0 text-right whitespace-nowrap max-sm:w-24">
        <div className="font-display text-sm font-semibold">{formatUsd(session.cost.usd)}</div>
        {session.cost.estimated ? <Estimated /> : null}
        <div className="my-1 ml-auto h-1 w-20 overflow-hidden rounded-full bg-muted" aria-hidden>
          <motion.div
            className="h-full origin-left rounded-full"
            style={{ background: color }}
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: isNil(session.cost.usd) ? 0 : Math.max(0.04, session.cost.usd / highest) }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
        <div className="text-[11px] text-muted-foreground">{formatDuration(session.durationMs)}</div>
      </div>
    </motion.li>
  );
}

export function SessionList({ sessions, sort, ...rest }: Props) {
  const highest = max(sessions.map((session) => session.cost.usd ?? 0)) || 1;
  const byDay = isEqual(sort, 'activity');
  const groups = byDay ? Object.entries(groupBy(sessions, (session) => formatDay(session.lastActivityAt))) : [[SORT_TITLE[sort], sessions] as const];
  return (
    <>
      {groups.map(([label, list]) => (
        <div key={label} className="mt-6 grid grid-cols-1 gap-x-6 lg:grid-cols-[6rem_minmax(0,1fr)]">
          <h2 className="mb-2 self-start font-display text-base font-semibold lg:sticky lg:top-20">
            {label}
            <span className="block font-sans text-xs font-normal text-muted-foreground">{formatUsd(sumBy(list, (session) => session.cost.usd ?? 0))}</span>
          </h2>
          <ul className="min-w-0 space-y-1.5">
            {list.map((session, i) => (
              <SessionCard key={keyId(session)} session={session} highest={highest} order={i} {...rest} />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
