import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isEqual, isNil } from 'lodash-es';
import type { SessionKey } from '@atrio/core';
import { api } from '../../api';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { plural } from '../../format';

export interface Target extends SessionKey {
  title: string;
}

interface Props {
  targets: Target[];
  onlyEmpty?: boolean;
  onClose: (deleted: SessionKey[]) => void;
}

export function DeleteDialog({ targets, onlyEmpty, onClose }: Props) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      api.remove(
        targets.map(({ accountId, sessionId }) => ({ accountId, sessionId })),
        onlyEmpty,
      ),
    onSuccess: () => client.invalidateQueries(),
  });
  const results = remove.data;
  const close = () => onClose((results ?? []).filter((result) => result.ok).map((result) => result.key));
  const resultOf = (target: Target) =>
    results?.find((result) => isEqual(result.key.sessionId, target.sessionId) && isEqual(result.key.accountId, target.accountId));

  return (
    <Dialog open onOpenChange={(open) => !open && !remove.isPending && close()}>
      <DialogContent showCloseButton={false} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Apagar {plural(targets.length, 'sessão', 'sessões')} para sempre</DialogTitle>
        </DialogHeader>
        <ul className="max-h-40 overflow-y-auto rounded-lg border">
          {targets.map((target) => {
            const result = resultOf(target);
            return (
              <li key={`${target.accountId}/${target.sessionId}`} className="border-b px-3 py-1.5 last:border-0">
                <span className="block truncate">{target.title}</span>
                {isNil(result) ? null : (
                  <span className={`text-xs font-medium ${result.ok ? 'text-live' : 'text-destructive'}`}>{result.ok ? 'Apagada' : result.error}</span>
                )}
              </li>
            );
          })}
        </ul>
        {results ? null : (
          <>
            <p>
              <strong>É apagado:</strong> a conversa e os subagentes, o histórico de arquivos editados, o ambiente da sessão, o
              resumo do Atrio e o registro de segundo plano. Não há como desfazer.
            </p>
            <p className="text-xs text-muted-foreground">
              <strong>Permanece:</strong> pedidos digitados em history.jsonl, planos em plans/, um marcador interno do Claude Code,
              worktrees e o que já foi enviado à Anthropic.
            </p>
          </>
        )}
        {remove.error ? (
          <p role="alert" className="text-destructive">
            {remove.error.message}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close} disabled={remove.isPending}>
            {results ? 'Fechar' : 'Cancelar'}
          </Button>
          {results ? null : (
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? 'Apagando…' : `Apagar ${plural(targets.length, 'sessão', 'sessões')}`}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
