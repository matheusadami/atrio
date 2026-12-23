import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { Check, Copy, Folder as FolderIcon, GitBranch, GitPullRequest } from 'lucide-react';
import { isNil } from 'lodash-es';
import type { Folder, PullRequest } from '@atrio/core';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

const CONFIRMATION_MS = 2000;

export const Estimated = () => <span className="text-[10px] font-medium text-tangerine-ink">Estimado</span>;

export const Live = () => (
  <span className="eq inline-flex h-3.5 items-end gap-[2px]" role="img" aria-label="Sessão aberta">
    <i />
    <i />
    <i />
    <i />
  </span>
);

function useCopy(text: string) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), CONFIRMATION_MS);
  };
  return { copied, copy };
}

const Confirmation = ({ copied }: { copied: boolean }) =>
  copied ? (
    <span role="status" className="text-xs font-medium text-live">
      Copiado
    </span>
  ) : null;

interface CopyButtonProps {
  text: string;
  label: string;
  hint?: string;
  variant?: 'default' | 'outline' | 'ghost';
  className?: string;
  children?: ReactNode;
}

export function CopyButton({ text, label, hint, variant = 'outline', className = '', children }: CopyButtonProps) {
  const { copied, copy } = useCopy(text);
  const button = (
    <Button variant={variant} size={children ? 'default' : 'icon'} aria-label={label} title={hint ? undefined : label} onClick={copy}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {children}
    </Button>
  );
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {hint ? (
        <Tooltip>
          <TooltipTrigger render={button} />
          <TooltipContent>{hint}</TooltipContent>
        </Tooltip>
      ) : (
        button
      )}
      <Confirmation copied={copied} />
    </span>
  );
}

function CopyPart(props: { text: string; label: string; className: string; children?: ReactNode }) {
  const { copied, copy } = useCopy(props.text);
  return (
    <button
      type="button"
      aria-label={props.label}
      title={`${props.label}: ${props.text}`}
      onClick={(event) => {
        event.stopPropagation();
        void copy();
      }}
      className={`group/copy flex min-w-0 items-center gap-1 px-1.5 py-0.5 transition-colors ${props.className}`}
    >
      {props.children}
      {copied ? (
        <Check className="size-3 shrink-0 text-live" aria-hidden />
      ) : (
        <Copy className="size-3 shrink-0 opacity-40 group-hover/copy:opacity-100" aria-hidden />
      )}
      {copied ? <span role="status" className="sr-only">Copiado</span> : null}
    </button>
  );
}

const CHIP = 'relative z-[1] inline-flex max-w-full overflow-hidden rounded-md border bg-card font-mono text-[11px] leading-5';

/** Pasta e branch lado a lado; cada metade copia o seu valor. */
export function FolderChip({ folder }: { folder: Folder }) {
  const name = isNil(folder.worktree) ? folder.folder : `${folder.folder} › ${folder.worktree}`;
  return (
    <span className={CHIP}>
      <CopyPart text={folder.path} label="Copiar pasta" className="shrink-0 bg-muted font-semibold hover:bg-accent">
        <FolderIcon className="size-3 shrink-0" aria-hidden />
        {name}
      </CopyPart>
      {isNil(folder.branch) ? null : (
        <CopyPart text={folder.branch} label="Copiar branch" className="text-primary hover:bg-primary/10">
          <GitBranch className="size-3 shrink-0" aria-hidden />
          <span className="truncate" title={folder.recorded ? 'Última branch registrada: a pasta não existe mais' : 'Branch atual'}>
            {folder.branch}
          </span>
        </CopyPart>
      )}
    </span>
  );
}

export function PullRequestChip({ pr }: { pr: PullRequest }) {
  return (
    <span className={CHIP}>
      <a
        href={pr.url}
        target="_blank"
        rel="noreferrer"
        title={pr.url}
        onClick={(event) => event.stopPropagation()}
        className="flex min-w-0 items-center gap-1 px-1.5 py-0.5 font-semibold text-live transition-colors hover:bg-live/10"
      >
        <GitPullRequest className="size-3 shrink-0" aria-hidden />
        <span className="truncate">{isNil(pr.number) ? pr.repo : `${pr.repo} #${pr.number}`}</span>
      </a>
      <CopyPart text={pr.url} label="Copiar link do PR" className="border-l hover:bg-muted" />
    </span>
  );
}

/** Número que desliza até o novo valor quando o filtro muda. */
export function Ticker({ value, format }: { value?: number; format: (n?: number) => string }) {
  const node = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (isNil(value)) {
      if (node.current) node.current.textContent = format();
      return;
    }
    const controls = animate(from.current, value, {
      duration: still ? 0 : 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (current) => {
        from.current = current;
        if (node.current) node.current.textContent = format(current);
      },
      onComplete: () => {
        from.current = value;
        if (node.current) node.current.textContent = format(value);
      },
    });
    return () => controls.stop();
  }, [value, format, still]);
  return <span ref={node}>{format(value)}</span>;
}

export function InlineEdit(props: { label: string; initial: string; onSave: (value: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(props.initial);
  return (
    <form
      className="flex min-w-0 flex-1 gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) props.onSave(value.trim());
      }}
    >
      <Input
        aria-label={props.label}
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (!event.key.startsWith('Esc')) return;
          event.stopPropagation();
          props.onCancel();
        }}
      />
    </form>
  );
}
