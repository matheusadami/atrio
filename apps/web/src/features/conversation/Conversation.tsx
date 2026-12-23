import { useCallback, useEffect, useMemo, useState, type RefCallback } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronRight, ChevronUp, Search } from 'lucide-react';
import { includes, isEmpty, isEqual, isNil, last, without } from 'lodash-es';
import type { ConversationItem, TextItem, ToolItem } from '@atrio/core';
import { Button } from '../../components/ui/button';
import { formatTime, stripAccentsAndCase } from '../../format';
import { Markdown } from './Markdown';

const LONG_MESSAGE = 600;
const HUGE_MESSAGE = 20000;
const SUBAGENT_PAGE = 50;

const isText = (item: ConversationItem): item is TextItem => isEqual(item.type, 'text');

/** Formatar um texto enorme trava a tela: o começo vem formatado e o resto, sob pedido, como texto puro. */
function HugeMessage({ text }: { text: string }) {
  const [full, setFull] = useState(false);
  return (
    <>
      {full ? <pre className="font-sans break-words whitespace-pre-wrap">{text}</pre> : <Markdown text={text.slice(0, HUGE_MESSAGE)} />}
      <Button variant="outline" size="xs" className="mt-1 text-foreground" onClick={() => setFull(!full)}>
        {full ? 'Mostrar menos' : 'Mostrar tudo'}
      </Button>
    </>
  );
}

interface Expansion {
  expanded: boolean;
  onToggle: () => void;
}

function MessageBody({ text, expanded, onToggle }: { text: string } & Expansion) {
  if (text.length > HUGE_MESSAGE) return <HugeMessage text={text} />;
  if (text.length <= LONG_MESSAGE) return <Markdown text={text} />;
  return (
    <>
      <div className={expanded ? '' : 'max-h-28 overflow-hidden [mask-image:linear-gradient(black_60%,transparent)]'}>
        <Markdown text={text} />
      </div>
      <button type="button" onClick={onToggle} className="mt-1 text-xs font-semibold underline underline-offset-2">
        {expanded ? 'Ver menos' : 'Ver mais'}
      </button>
    </>
  );
}

function SubagentItems({ items }: { items: ConversationItem[] }) {
  const [limit, setLimit] = useState(SUBAGENT_PAGE);
  const [expanded, setExpanded] = useState<string[]>([]);
  return (
    <>
      {items.slice(0, limit).map((item) => (
        <Item
          key={item.id}
          item={item}
          userLabel="Pedido"
          expanded={includes(expanded, item.id)}
          onToggle={() => setExpanded(includes(expanded, item.id) ? without(expanded, item.id) : [...expanded, item.id])}
        />
      ))}
      {items.length > limit ? (
        <Button variant="outline" size="xs" onClick={() => setLimit(limit + SUBAGENT_PAGE)}>
          Mostrar mais ({items.length - limit})
        </Button>
      ) : null}
    </>
  );
}

function Tool({ tool }: { tool: ToolItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight className={`size-3.5 ${open ? 'rotate-90' : ''}`} aria-hidden />
        Ferramenta: {tool.name}
      </button>
      {open ? (
        <div className="mt-1 space-y-1">
          <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 text-xs">{tool.input}</pre>
          <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">{tool.result ?? 'Sem resultado.'}</pre>
          {tool.agent ? (
            <div className="rounded-lg border p-2">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">Conversa do subagente</p>
              <SubagentItems items={tool.agent} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Item({ item, userLabel = 'Você', ...expansion }: { item: ConversationItem; userLabel?: string } & Expansion) {
  if (isEqual(item.type, 'tool')) return <div className="py-1"><Tool tool={item as ToolItem} /></div>;
  if (!isText(item)) {
    return <p className="border-y border-dashed py-1 text-center text-xs text-muted-foreground">Conversa compactada aqui</p>;
  }
  const mine = isEqual(item.role, 'user');
  return (
    <article className={`py-1.5 ${mine ? 'ml-10' : 'from-claude mr-10'}`}>
      <div className={`rounded-xl px-3 py-2 text-[13px] leading-relaxed ${mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted'}`}>
        <MessageBody text={item.markdown} {...expansion} />
      </div>
      <header className={`mt-0.5 flex gap-1.5 text-[11px] text-muted-foreground ${mine ? 'justify-end' : ''}`}>
        <span className="font-medium">{mine ? userLabel : 'Claude'}</span>
        <time>{formatTime(item.at)}</time>
      </header>
    </article>
  );
}

export function Conversation({ items, targetId, query }: { items: ConversationItem[]; targetId?: string; query: string }) {
  const [scroller, setScroller] = useState<HTMLDivElement>();
  const attachScroller = useCallback<RefCallback<HTMLDivElement>>((element) => setScroller(element ?? undefined), []);
  const [term, setTerm] = useState(isNil(targetId) ? '' : query.replace(/"/g, ''));
  const [onlyMine, setOnlyMine] = useState(false);
  const [step, setStep] = useState(0);
  const [expanded, setExpanded] = useState<string[]>(isNil(targetId) ? [] : [targetId]);

  const shown = useMemo(() => (onlyMine ? items.filter((item) => isText(item) && isEqual(item.role, 'user')) : items), [items, onlyMine]);
  const wanted = stripAccentsAndCase(term.trim());
  const hits = useMemo(
    () => (isEmpty(wanted) ? [] : shown.flatMap((item, i) => (isText(item) && stripAccentsAndCase(item.markdown).includes(wanted) ? [i] : []))),
    [shown, wanted],
  );
  const clicked = hits.find((i) => isEqual(shown[i]?.id, targetId));
  const newest = hits.length - 1 - (step % Math.max(1, hits.length));
  const found = isEqual(step, 0) && !isNil(clicked) ? clicked : hits[newest];
  const position = isNil(found) ? 0 : hits.length - hits.indexOf(found);

  const virtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => scroller ?? null,
    estimateSize: () => 72,
    getItemKey: (i) => shown[i]?.id ?? i,
    overscan: 8,
  });

  useEffect(() => {
    if (isNil(scroller) || !isNil(found)) return;
    const target = shown.findIndex((item) => isEqual(item.id, targetId));
    virtualizer.scrollToIndex(target < 0 ? shown.length - 1 : target, { align: target < 0 ? 'end' : 'start' });
  }, [scroller, shown, targetId, found, virtualizer]);

  useEffect(() => {
    if (!isNil(scroller) && !isNil(found)) virtualizer.scrollToIndex(found, { align: 'center' });
  }, [scroller, found, virtualizer]);

  const toggle = (id: string) => setExpanded((open) => (includes(open, id) ? without(open, id) : [...open, id]));
  const move = (by: number) => setStep((current) => (current + by + hits.length) % Math.max(1, hits.length));

  if (isEmpty(items)) return <p className="p-4 text-muted-foreground">Não há mensagens nesta sessão.</p>;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2">
        <label className="relative flex min-w-40 flex-1 items-center">
          <Search className="absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
          <input
            aria-label="Buscar nesta conversa"
            placeholder="Buscar nesta conversa"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
              setStep(0);
            }}
            onKeyDown={(event) => event.key.startsWith('Enter') && move(1)}
            className="h-7 w-full rounded-md border bg-card pr-2 pl-8 text-xs outline-none focus:border-primary"
          />
        </label>
        {isEmpty(wanted) ? null : (
          <>
            <span className="text-xs text-muted-foreground" role="status">
              {isEmpty(hits) ? 'nada' : `${position} de ${hits.length}`}
            </span>
            <Button variant="ghost" size="icon-xs" aria-label="Ocorrência anterior" onClick={() => move(1)}>
              <ChevronUp />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label="Ocorrência seguinte" onClick={() => move(-1)}>
              <ChevronDown />
            </Button>
          </>
        )}
        <Button
          variant={onlyMine ? 'default' : 'outline'}
          size="xs"
          aria-pressed={onlyMine}
          onClick={() => {
            setOnlyMine(!onlyMine);
            setStep(0);
          }}
        >
          Só meus pedidos
        </Button>
        <Button variant="ghost" size="xs" onClick={() => virtualizer.scrollToIndex(0)}>
          Início
        </Button>
        <Button variant="ghost" size="xs" onClick={() => virtualizer.scrollToIndex(shown.length - 1, { align: 'end' })}>
          Fim
        </Button>
      </div>
      <div ref={attachScroller} className="min-h-0 flex-1 overflow-y-auto px-3" tabIndex={0} role="region" aria-label="Mensagens">
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((virtual) => {
            const item = shown[virtual.index];
            if (!item) return null;
            const marked = isEqual(virtual.index, found) || (isEmpty(wanted) && isEqual(item.id, targetId));
            return (
              <div
                key={virtual.key}
                ref={virtualizer.measureElement}
                data-index={virtual.index}
                className={`absolute top-0 left-0 w-full ${marked ? 'rounded-xl outline-2 outline-tangerine' : ''}`}
                style={{ transform: `translateY(${virtual.start}px)` }}
              >
                <Item item={item} expanded={includes(expanded, item.id)} onToggle={() => toggle(item.id)} />
              </div>
            );
          })}
        </div>
      </div>
      {isNil(last(shown)) ? <p className="p-3 text-muted-foreground">Nenhum pedido seu nesta conversa.</p> : null}
    </div>
  );
}
