import type { MouseEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Cloud, Command, Moon, RotateCw, Sun, Users } from 'lucide-react';
import { includes, isEmpty, without } from 'lodash-es';
import type { Account } from '@atrio/core';
import { accountColor } from '../../accountColors';
import { Button } from '../../components/ui/button';

export function ThemeButton({ dark, onToggle }: { dark: boolean; onToggle: (event: MouseEvent) => void }) {
  return (
    <Button variant="ghost" size="icon" aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={onToggle}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={String(dark)} initial={{ rotate: -90, scale: 0 }} animate={{ rotate: 0, scale: 1 }} exit={{ rotate: 90, scale: 0 }} transition={{ duration: 0.18 }}>
          {dark ? <Sun /> : <Moon />}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

interface Props {
  accounts: Account[];
  selected: string[];
  fetching: boolean;
  themeButton: ReactNode;
  onSelect: (accountIds: string[]) => void;
  onManage: () => void;
  onRefresh: () => void;
  onCommands: () => void;
}

export function Header(props: Props) {
  const { accounts, selected } = props;
  const toggle = (id: string) => props.onSelect(includes(selected, id) ? without(selected, id) : [...selected, id]);
  const options = [
    { id: '', name: 'Todas', pressed: isEmpty(selected), press: () => props.onSelect([]) },
    ...accounts.map((account) => ({ id: account.id, name: account.name, pressed: includes(selected, account.id), press: () => toggle(account.id) })),
  ];
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 lg:px-6">
      <div className="mx-auto flex max-w-[80rem] flex-wrap items-center gap-2 rounded-2xl border bg-card/75 p-2 shadow-lift backdrop-blur-xl">
        <h1 className="flex items-center gap-2 px-2 font-display text-lg font-bold tracking-tight">
          <svg viewBox="0 0 24 24" className="size-6 text-primary" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M4 21V11a8 8 0 0 1 16 0v10" />
            <path d="M9 21v-8a3 3 0 0 1 6 0v8" />
          </svg>
          Atrio
        </h1>
        <div role="group" aria-label="Contas" className="flex max-w-full overflow-x-auto rounded-xl bg-muted p-1 max-sm:order-3 max-sm:w-full sm:ml-2">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={option.pressed}
              onClick={option.press}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 font-medium whitespace-nowrap transition-colors ${option.pressed ? 'bg-card shadow-lift' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {isEmpty(option.id) ? null : <span className="size-2 rounded-full" style={{ background: accountColor(accounts, option.id) }} aria-hidden />}
              {option.name}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="icon" aria-label="Gerenciar contas" title="Gerenciar contas" onClick={props.onManage}>
          <Users />
        </Button>
        <Button variant="ghost" className="ml-auto text-muted-foreground" onClick={props.onCommands}>
          <Command /> <span className="max-md:hidden">Comandos</span> <kbd className="rounded bg-muted px-1.5 text-xs max-md:hidden">⌘K</kbd>
        </Button>
        <Button variant="ghost" size="icon" aria-label="Atualizar" title="Atualizar" onClick={props.onRefresh}>
          <RotateCw className={props.fetching ? 'animate-spin motion-reduce:animate-none' : ''} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Sessões na nuvem"
          title="Sessões na nuvem (a conta exibida lá depende do login do navegador)"
          render={<a href="https://claude.ai/code" target="_blank" rel="noreferrer" />}
          nativeButton={false}
        >
          <Cloud />
        </Button>
        {props.themeButton}
      </div>
    </header>
  );
}
