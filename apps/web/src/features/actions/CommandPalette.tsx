import type { Account, SessionKey, SessionRow } from '@atrio/core';
import { accountColor } from '../../accountColors';
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../components/ui/command';
import { formatUsd } from '../../format';

interface Props {
  open: boolean;
  sessions: SessionRow[];
  accounts: Account[];
  onOpenChange: (open: boolean) => void;
  onOpen: (session: SessionKey) => void;
}

export function CommandPalette({ open, sessions, accounts, onOpenChange, onOpen }: Props) {
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Comandos" description="Ir para uma sessão">
      <Command>
        <CommandInput placeholder="Ir para uma sessão…" />
        <CommandList>
          <CommandEmpty>Nada encontrado.</CommandEmpty>
          <CommandGroup heading="Sessões">
            {sessions.map((session) => (
              <CommandItem
                key={`${session.accountId}/${session.sessionId}`}
                value={`${session.title} ${session.project ?? ''} ${session.accountId} ${session.sessionId}`}
                onSelect={() => {
                  onOpenChange(false);
                  onOpen(session);
                }}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: accountColor(accounts, session.accountId) }} aria-hidden />
                <span className="truncate">{session.title}</span>
                <span className="ml-auto text-xs text-muted-foreground">{formatUsd(session.cost.usd)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
