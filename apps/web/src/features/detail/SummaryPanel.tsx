import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Hourglass, MessageSquare, Signpost, Sparkles } from 'lucide-react';
import { isEqual, isNil } from 'lodash-es';
import { parseSummary, type Session, type SummarySection, type SummarySectionTitle } from '@atrio/core';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';

const KINDS: Record<SummarySectionTitle, { icon: typeof Check; color: string }> = {
  Pedido: { icon: MessageSquare, color: 'var(--iris)' },
  Feito: { icon: Check, color: 'var(--live)' },
  Decisões: { icon: Signpost, color: 'var(--iris)' },
  Pendente: { icon: Hourglass, color: 'var(--tangerine)' },
};
const PLAIN = { icon: Sparkles, color: 'var(--iris)' };
const SHOWN_ITEMS = 3;

function Step({ section, last, order }: { section: SummarySection; last: boolean; order: number }) {
  const [all, setAll] = useState(false);
  const { icon: Icon, color } = section.title ? KINDS[section.title] : PLAIN;
  const pending = isEqual(section.title, 'Pendente');
  const visible = all || pending ? section.items : section.items.slice(0, SHOWN_ITEMS);
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: order * 0.07, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex gap-3 pb-5 last:pb-0"
    >
      {last ? null : <span className="absolute top-9 bottom-1 left-4 w-px bg-border" aria-hidden />}
      <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in oklch, ${color} 16%, transparent)`, color }} aria-hidden>
        <Icon className="size-4" />
      </span>
      <div className={`min-w-0 flex-1 ${pending ? '-mt-1 rounded-xl bg-tangerine/10 px-3 py-2' : 'pt-1'}`}>
        {section.title ? <h3 className="font-display text-sm font-semibold">{section.title}</h3> : null}
        <ul className="mt-1 space-y-1.5 text-[13px] leading-relaxed break-words">
          {visible.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
        {section.items.length > visible.length ? (
          <button type="button" onClick={() => setAll(true)} className="mt-1.5 text-xs font-semibold text-primary">
            Ver mais ({section.items.length - visible.length})
          </button>
        ) : null}
      </div>
    </motion.li>
  );
}

interface Props {
  session: Session;
  account: string;
  pending: boolean;
  error?: string;
  onGenerate: () => void;
}

/** O resumo é o caminho da sessão: do pedido ao que ficou pendente, ligados por um fio. */
export function SummaryPanel({ session, account, pending, error, onGenerate }: Props) {
  const { summary } = session;
  const sections = isNil(summary) ? [] : parseSummary(summary.text);
  return (
    <div className="space-y-4">
      {pending ? (
        <div role="status" aria-label="Gerando resumo" className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-10/12" />
          <Skeleton className="h-4 w-7/12" />
        </div>
      ) : isNil(summary) ? (
        <>
          <button
            type="button"
            onClick={onGenerate}
            aria-label="Gerar resumo"
            className="group flex w-full items-center gap-3 rounded-xl border border-dashed p-3 text-left transition-colors hover:border-primary hover:bg-primary/5"
          >
            <span className="grid size-8 shrink-0 place-content-center rounded-lg bg-primary text-primary-foreground transition-transform group-hover:scale-110 group-hover:rotate-6">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <span className="text-[13px]">
              <span className="block font-medium">Gerar resumo</span>
              <span className="text-muted-foreground">Usa a cota da conta {account}</span>
            </span>
          </button>
          <dl className="space-y-3 text-[13px]">
            {[
              ['Primeiro pedido', session.firstPrompt],
              ['Último pedido', session.lastPrompt],
            ].map(([label, prompt]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="line-clamp-6 break-words">{prompt ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            {summary.outdated ? <span className="rounded-full bg-tangerine/15 px-2 py-0.5 text-xs font-medium text-tangerine-ink">Desatualizado</span> : <span />}
            <Button variant="ghost" size="xs" onClick={onGenerate} title={`Usa a cota da conta ${account}`}>
              <Sparkles /> Gerar de novo
            </Button>
          </div>
          <ol>
            {sections.map((section, i) => (
              <Step key={section.title ?? i} section={section} order={i} last={i >= sections.length - 1} />
            ))}
          </ol>
        </>
      )}
      {error ? (
        <p role="alert" className="text-destructive">
          {error} Tente de novo.
        </p>
      ) : null}
    </div>
  );
}
