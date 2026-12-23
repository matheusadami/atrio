import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { includes, isEmpty, isEqual } from 'lodash-es';
import type { Account } from '@atrio/core';
import { accountColor } from '../../accountColors';
import { api } from '../../api';
import { InlineEdit } from '../../components/parts';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';

function AddFolderForm(props: { saving: boolean; onSave: (folder: { dir: string; name: string }) => void; onCancel: () => void }) {
  const [dir, setDir] = useState('~/');
  const [name, setName] = useState('');
  const folder = { dir: dir.trim(), name: name.trim() };
  const incomplete = isEmpty(folder.name) || includes(['', '~', '~/'], folder.dir);
  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!incomplete) props.onSave(folder);
      }}
    >
      <label className="block space-y-1 text-xs text-muted-foreground">
        Caminho da pasta
        <Input autoFocus value={dir} onChange={(event) => setDir(event.target.value)} className="font-mono text-foreground" />
      </label>
      <label className="block space-y-1 text-xs text-muted-foreground">
        Nome da conta
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Trabalho" className="text-foreground" />
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={props.onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={incomplete || props.saving}>
          Adicionar
        </Button>
      </div>
    </form>
  );
}

interface Props {
  accounts: Account[];
  startAdding?: boolean;
  onRemoved: (accountId: string) => void;
  onClose: () => void;
}

export function AccountsDialog({ accounts, startAdding = false, onRemoved, onClose }: Props) {
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(startAdding);
  const [removing, setRemoving] = useState<string>();
  const client = useQueryClient();
  const done = () => {
    setEditing(undefined);
    setAdding(false);
    return client.invalidateQueries();
  };
  const rename = useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api.renameAccount(id, name), onSuccess: done });
  const add = useMutation({ mutationFn: api.addAccountFolder, onSuccess: done });
  const remove = useMutation({
    mutationFn: api.removeAccount,
    onSuccess: (_, accountId) => {
      setRemoving(undefined);
      onRemoved(accountId);
      return done();
    },
  });
  const error = rename.error ?? add.error ?? remove.error;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Contas</DialogTitle>
          <DialogDescription>
            A pasta ~/.claude entra sozinha. Adicione outras pastas do Claude Code que tenham uma subpasta "projects".
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-[50dvh] space-y-1.5 overflow-y-auto">
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: accountColor(accounts, account.id) }} aria-hidden />
              {isEqual(editing, account.id) ? (
                <InlineEdit
                  label={`Nome da conta ${account.name}`}
                  initial={account.name}
                  onSave={(name) => rename.mutate({ id: account.id, name })}
                  onCancel={() => setEditing(undefined)}
                />
              ) : isEqual(removing, account.id) ? (
                <>
                  <p className="min-w-0 flex-1 text-xs">
                    Remover <strong>{account.name}</strong> do Atrio? Nenhum arquivo é apagado.
                  </p>
                  <Button variant="ghost" size="sm" onClick={() => setRemoving(undefined)}>
                    Cancelar
                  </Button>
                  <Button variant="destructive" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(account.id)}>
                    Remover
                  </Button>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1" title={account.configDir}>
                    <p className="truncate font-medium">{account.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{account.email ?? '—'} · {account.organization ?? '—'}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Renomear conta ${account.name}`} onClick={() => setEditing(account.id)}>
                    <Pencil />
                  </Button>
                  {account.isDefault ? null : (
                    <Button variant="ghost" size="icon-sm" aria-label={`Remover conta ${account.name}`} title="Remover do Atrio" onClick={() => setRemoving(account.id)}>
                      <Trash2 />
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {adding ? (
          <AddFolderForm saving={add.isPending} onSave={(folder) => add.mutate(folder)} onCancel={() => setAdding(false)} />
        ) : (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <FolderPlus /> Adicionar pasta
          </Button>
        )}
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
