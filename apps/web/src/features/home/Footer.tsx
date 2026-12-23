import { Button } from '../../components/ui/button';
import { plural } from '../../format';

interface Props {
  count: number;
  hiddenEmpty: number;
  showingEmpty: boolean;
  loading: boolean;
  onShowEmpty: () => void;
  onDeleteAllEmpty: () => void;
}

export function Footer({ count, hiddenEmpty, showingEmpty, loading, onShowEmpty, onDeleteAllEmpty }: Props) {
  return (
    <footer className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
      {showingEmpty ? (
        <Button variant="destructive" disabled={loading || !count} onClick={onDeleteAllEmpty}>
          Apagar todas as vazias
        </Button>
      ) : null}
      {!showingEmpty && hiddenEmpty > 0 ? (
        <>
          <span>{plural(hiddenEmpty, 'vazia escondida', 'vazias escondidas')}</span>
          <Button variant="outline" size="xs" onClick={onShowEmpty}>
            Mostrar vazias
          </Button>
        </>
      ) : null}
    </footer>
  );
}
