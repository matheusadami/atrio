import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { isEmpty, isNil } from 'lodash-es';
import { tokenCount, type Session } from '@atrio/core';
import { Estimated } from '../../components/parts';
import { formatDateTime, formatDuration, formatModel, formatTokens, formatUsd } from '../../format';

const PARTS = [
  { label: 'Leitura de cache', color: 'var(--iris)', valueOf: (usage: Session['usage']) => usage?.cacheRead },
  { label: 'Escrita de cache', color: 'color-mix(in oklch, var(--iris) 45%, var(--card))', valueOf: (usage: Session['usage']) => (usage ? usage.cacheWrite5m + usage.cacheWrite1h : undefined) },
  { label: 'Saída', color: 'var(--live)', valueOf: (usage: Session['usage']) => usage?.output },
  { label: 'Entrada', color: 'var(--tangerine)', valueOf: (usage: Session['usage']) => usage?.input },
];

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col-reverse justify-end gap-0.5 rounded-lg bg-muted/60 px-2.5 py-2">
    <dt className="text-[11px] leading-tight text-muted-foreground">{label}</dt>
    <dd className="truncate text-sm font-semibold">{children}</dd>
  </div>
);

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-[11px] text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 font-medium break-words">{children}</dd>
  </div>
);

const Moment = ({ label, iso }: { label: string; iso?: string }) => (
  <div className="relative pl-4 before:absolute before:top-[5px] before:left-0 before:size-[7px] before:rounded-full before:border-2 before:border-iris not-last:pb-2.5 not-last:after:absolute not-last:after:top-[14px] not-last:after:bottom-0 not-last:after:left-[3px] not-last:after:w-px not-last:after:bg-border">
    <dt className="text-[11px] text-muted-foreground">{label}</dt>
    <dd className="font-medium">{formatDateTime(iso)}</dd>
  </div>
);

export function Numbers({ session, account, accountColor }: { session: Session; account: string; accountColor: string }) {
  const { usage } = session;
  const total = usage ? tokenCount(usage) : undefined;
  return (
    <div className="space-y-4 text-[13px]">
      <div>
        <p className="font-display text-2xl font-semibold tracking-tight">{formatUsd(session.cost.usd)}</p>
        <p className="flex gap-1.5 text-xs text-muted-foreground">
          Custo equivalente em API {session.cost.estimated ? <Estimated /> : null}
        </p>
      </div>
      <div>
        <p className="mb-1.5 flex justify-between">
          <span className="text-muted-foreground">Tokens</span>
          <strong>{formatTokens(total)}</strong>
        </p>
        {total ? (
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {PARTS.map((part, i) => (
              <motion.span
                key={part.label}
                style={{ background: part.color, minWidth: 4 }}
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: (part.valueOf(usage) ?? 0) / total }}
                transition={{ delay: 0.25 + i * 0.07, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              />
            ))}
          </div>
        ) : null}
        <ul className="mt-2 space-y-1 text-xs">
          {PARTS.map((part) => (
            <li key={part.label} className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: part.color }} aria-hidden />
              {part.label}
              <span className="ml-auto font-medium">{formatTokens(part.valueOf(usage))}</span>
            </li>
          ))}
        </ul>
      </div>
      <dl className="grid grid-cols-2 gap-1.5">
        <Stat label="Tempo total">{formatDuration(session.durationMs)}</Stat>
        <Stat label="Resposta do Claude">{formatDuration(session.responseMs)}</Stat>
        <Stat label="Linhas">
          {isNil(session.linesAdded) ? (
            '—'
          ) : (
            <>
              <span className="text-live">+{session.linesAdded}</span> <span className="text-destructive">−{session.linesRemoved ?? '—'}</span>
            </>
          )}
        </Stat>
        <Stat label="Claude Code">{session.version ?? '—'}</Stat>
      </dl>
      <dl className="space-y-3 border-t pt-3 text-xs">
        <Field label="Conta">
          <span className="flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full" style={{ background: accountColor }} aria-hidden />
            {account}
          </span>
        </Field>
        <Field label="Modelos">
          {isEmpty(session.models) ? (
            '—'
          ) : (
            <span className="mt-1 flex flex-wrap gap-1">
              {session.models.map((model) => (
                <span key={model} className="rounded-md border px-1.5 py-0.5 text-[11px]">
                  {formatModel(model)}
                </span>
              ))}
            </span>
          )}
        </Field>
        <Field label="Projeto">
          <span className="font-mono text-[11px] break-all">{session.project ?? '—'}</span>
        </Field>
      </dl>
      <dl className="border-t pt-3 text-xs">
        <Moment label="Início" iso={session.startedAt} />
        <Moment label="Última atividade" iso={session.lastActivityAt} />
      </dl>
      <dl className="space-y-3 border-t pt-3 text-xs">
        {isNil(session.continuedIn) ? null : (
          <Field label="Continuou em">
            <code className="text-[11px] break-all">{session.continuedIn}</code>
          </Field>
        )}
        <Field label="ID">
          <code className="text-[11px] break-all text-muted-foreground">{session.sessionId}</code>
        </Field>
      </dl>
    </div>
  );
}
