import { useState } from 'react';
import { motion } from 'motion/react';
import { first, isEmpty, isEqual, isNil, sortBy, sumBy } from 'lodash-es';
import type { Account, SessionRow } from '@atrio/core';
import { accountColor } from '../../accountColors';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip';
import { dayKey, daysAgo, formatDay, formatUsd } from '../../format';

const DAYS = [6, 5, 4, 3, 2, 1, 0];
const MAX_BLOCKS = 12;

interface Props {
  sessions: SessionRow[];
  accounts: Account[];
  day?: string;
  onDay: (day?: string) => void;
  onOpen: (session: SessionRow) => void;
}

/** A semana em blocos: cada bloco é uma sessão, a altura é o custo dela. */
export function Week({ sessions, accounts, day, onDay, onOpen }: Props) {
  const [hover, setHover] = useState<string>();
  const now = new Date();
  const columns = DAYS.map((ago) => {
    const date = daysAgo(now, ago);
    const key = dayKey(date);
    const own = sessions.filter((session) => !isNil(session.lastActivityAt) && isEqual(dayKey(new Date(session.lastActivityAt)), key));
    const sorted = sortBy(own, (session) => session.cost.usd ?? 0).reverse();
    return { key, label: first(formatDay(date.toISOString(), now).split(',')), sessions: sorted, usd: sumBy(sorted, (session) => session.cost.usd ?? 0) };
  });
  const highest = Math.max(1, ...columns.map((column) => column.usd));

  return (
    <div className="grid grid-cols-7 gap-2 sm:gap-4" role="group" aria-label="Custo por dia nos últimos 7 dias">
      {columns.map((column, i) => (
        <div key={column.key} className={`flex min-w-0 flex-col transition-opacity duration-300 ${!isNil(day) && !isEqual(day, column.key) ? 'opacity-35' : ''}`}>
          <div className="flex h-36 flex-col-reverse gap-[3px]">
            {column.sessions.slice(0, MAX_BLOCKS).map((session, position) => {
              const id = `${session.accountId}/${session.sessionId}`;
              const label = `${session.title}, ${formatUsd(session.cost.usd)}`;
              return (
                <Tooltip key={id}>
                  <TooltipTrigger
                    render={
                      <motion.button
                        type="button"
                        aria-label={label}
                        initial={{ scaleY: 0, opacity: 0 }}
                        animate={{ scaleY: 1, opacity: hover && !isEqual(hover, id) ? 0.35 : 1 }}
                        transition={{ scaleY: { type: 'spring', stiffness: 220, damping: 22, delay: i * 0.05 + position * 0.04 }, opacity: { duration: 0.2 } }}
                        whileHover={{ scaleX: 1.08 }}
                      />
                    }
                    onClick={() => onOpen(session)}
                    onMouseEnter={() => setHover(id)}
                    onMouseLeave={() => setHover(undefined)}
                    className="w-full origin-bottom rounded-md"
                    style={{ height: `max(7px, ${((session.cost.usd ?? 0) / highest) * 100}%)`, background: accountColor(accounts, session.accountId) }}
                  />
                  <TooltipContent>{label}</TooltipContent>
                </Tooltip>
              );
            })}
            {isEmpty(column.sessions) ? null : (
              <span className="mb-1 text-center text-[11px] font-medium text-muted-foreground max-sm:hidden">{formatUsd(column.usd)}</span>
            )}
          </div>
          <button
            type="button"
            aria-pressed={isEqual(day, column.key)}
            onClick={() => onDay(isEqual(day, column.key) ? undefined : column.key)}
            className={`mt-3 truncate rounded-full py-1 text-xs font-medium transition-colors ${isEqual(day, column.key) ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
          >
            {column.label}
          </button>
        </div>
      ))}
    </div>
  );
}
