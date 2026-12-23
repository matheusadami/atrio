import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isEqual } from 'lodash-es';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { fakeApi, id, row } from './fakeApi';

const open = async (title: string) => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('button', { name: title }));
  return { user, panel: within(await screen.findByRole('main', { name: 'Detalhe da sessão' })) };
};

describe('list', () => {
  it('shows totals with the estimate flag and hides empty sessions', async () => {
    fakeApi([row(1), row(2, { cost: { usd: 2, estimated: true } }), row(3, { isEmpty: true })]);
    render(<App />);

    const footer = await screen.findByRole('contentinfo');
    const totals = screen.getByRole('region', { name: 'Totais' });
    await waitFor(() => expect(totals.textContent).toContain('$3.00'));
    expect(totals.textContent).toContain('sessões2');
    expect(totals.textContent).toContain('Estimado');
    expect(footer.textContent).toContain('1 vazia escondida');
    expect(screen.queryByRole('button', { name: 'Session 3' })).toBeNull();
  });

  it('deletes all empty sessions after confirming', async () => {
    const api = fakeApi([row(1), row(3, { isEmpty: true })]);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Mostrar vazias' }));
    await user.click(await screen.findByRole('button', { name: 'Apagar todas as vazias' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/não há como desfazer/i)).toBeDefined();
    expect(dialog.getByText(/history\.jsonl/)).toBeDefined();
    await user.click(dialog.getByRole('button', { name: 'Apagar 1 sessão' }));

    expect(await dialog.findByText('Apagada')).toBeDefined();
    expect(api.requests.find((r) => r.path.endsWith('/delete'))?.body).toEqual({
      keys: [{ accountId: 'claude', sessionId: id(3) }],
      onlyEmpty: true,
    });
  });

  it('never offers real conversations to the delete-all-empty button while the list is loading', async () => {
    const api = fakeApi([row(1), row(3, { isEmpty: true })]);
    const user = userEvent.setup();
    render(<App />);
    const show = await screen.findByRole('button', { name: 'Mostrar vazias' });
    api.hold();

    await user.click(show);

    expect(screen.getByRole('button', { name: 'Apagar todas as vazias' })).toHaveProperty('disabled', true);
  });

  it('cannot be closed while deleting', async () => {
    const api = fakeApi([row(1)]);
    const { user, panel } = await open('Session 1');
    await user.click(panel.getByRole('button', { name: 'Apagar' }));
    const dialog = within(screen.getByRole('dialog'));
    api.hold();

    await user.click(dialog.getByRole('button', { name: 'Apagar 1 sessão' }));

    expect(dialog.getByRole('button', { name: 'Cancelar' })).toHaveProperty('disabled', true);
  });

  it('keeps filters in the URL and removes them one by one', async () => {
    window.history.replaceState(null, '', '/?accounts=claude&open=true');
    fakeApi([row(1, { isOpen: true })]);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Remover filtro Aberta' }));

    expect(window.location.search).toBe('?accounts=claude');
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(window.location.search).toBe('');
  });

  it('sorts by cost', async () => {
    fakeApi([row(1, { cost: { usd: 9, estimated: false } }), row(2)]);
    const user = userEvent.setup();
    render(<App />);
    const titles = () =>
      within(screen.getByRole('region', { name: 'Sessões' })).getAllByRole('button', { name: /^Session/ }).map((b) => b.textContent);

    await screen.findByRole('button', { name: 'Session 1' });
    expect(titles()).toEqual(['Session 2', 'Session 1']);
    await user.click(screen.getByRole('button', { name: 'Mais recentes' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Maior custo' }));

    await waitFor(() => expect(titles()).toEqual(['Session 1', 'Session 2']));
  });

  it('adds a folder only once it has both a path and a readable name', async () => {
    const api = fakeApi([row(1)]);
    render(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Gerenciar contas' }));
    await user.click(await screen.findByRole('button', { name: 'Adicionar pasta' }));
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Adicionar' });
    await user.type(screen.getByRole('textbox', { name: 'Caminho da pasta' }), '.claude-side');
    expect(save.disabled).toBe(true);
    await user.type(screen.getByRole('textbox', { name: 'Nome da conta' }), 'Side projects');
    await user.click(save);

    await waitFor(() =>
      expect(api.requests).toContainEqual({ method: 'POST', path: '/api/accounts', body: { dir: '~/.claude-side', name: 'Side projects' } }),
    );
  });

  it('offers a shortcut to link an account when there is none', async () => {
    fakeApi([], [], []);
    render(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Vincular conta' }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('textbox', { name: 'Caminho da pasta' })).toBeTruthy();
    expect(dialog.getByRole('textbox', { name: 'Nome da conta' })).toBeTruthy();
  });

  it('removes an added account after confirming, and drops its filter', async () => {
    window.history.replaceState(null, '', '/?accounts=claude-work');
    const api = fakeApi([row(1)]);
    render(<App />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Gerenciar contas' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.queryByRole('button', { name: 'Remover conta Padrão' })).toBeNull();
    await user.click(await dialog.findByRole('button', { name: 'Remover conta Work' }));
    expect(api.requests.some((r) => r.method === 'DELETE')).toBe(false);
    await user.click(dialog.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(api.requests).toContainEqual({ method: 'DELETE', path: '/api/accounts/claude-work', body: undefined }));
    await waitFor(() => expect(window.location.search).not.toContain('claude-work'));
  });

  it('asks to reload when the server restarted', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ code: 'stale_key' }), { status: 401 }));
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Recarregar' })).toBeDefined();
  });

  it('says why when loading fails', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'disk full' }), { status: 500 }));
    render(<App />);
    expect((await screen.findByRole('alert', {}, { timeout: 4000 })).textContent).toContain('disk full');
  });

  it('names each copy icon in a tooltip on hover', async () => {
    fakeApi([row(1)]);
    const user = userEvent.setup();
    render(<App />);

    await user.hover(await screen.findByRole('button', { name: 'Copiar ID de Session 1' }));
    expect(await screen.findByText('Copiar ID')).toBeDefined();
    await user.hover(screen.getByRole('button', { name: 'Copiar comando de Session 1' }));
    expect(await screen.findByText('Copiar comando')).toBeDefined();
  });

  it('keeps the chosen theme after a reload', async () => {
    fakeApi([row(1)]);
    const user = userEvent.setup();
    const first = render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Usar tema escuro' }));
    first.unmount();
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Usar tema claro' })).toBeDefined();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

describe('detail', () => {
  it('copies the ready command and confirms', async () => {
    fakeApi([row(1)]);
    const { user, panel } = await open('Session 1');

    await user.click(panel.getByRole('button', { name: 'Copiar comando' }));

    expect(await navigator.clipboard.readText()).toContain(`--resume ${id(1)}`);
    expect(panel.getByRole('status').textContent).toContain('Copiado');
  });

  it('saves the title with Enter and cancels with Esc', async () => {
    const api = fakeApi([row(1)]);
    const { user, panel } = await open('Session 1');

    await user.click(panel.getByRole('button', { name: 'Renomear' }));
    await user.type(panel.getByRole('textbox', { name: 'Nome da sessão' }), ' x{Escape}');
    expect(api.requests.some((r) => isEqual(r.method, 'PATCH'))).toBe(false);

    await user.click(panel.getByRole('button', { name: 'Renomear' }));
    await user.clear(panel.getByRole('textbox', { name: 'Nome da sessão' }));
    await user.type(panel.getByRole('textbox', { name: 'Nome da sessão' }), 'Renamed{Enter}');

    expect(await panel.findByRole('heading', { name: 'Renamed' })).toBeDefined();
  });

  it('blocks rename and delete while the session is open', async () => {
    fakeApi([row(1, { isOpen: true })]);
    const { panel } = await open('Session 1');

    expect(panel.getByRole('button', { name: 'Renomear' })).toHaveProperty('disabled', true);
    expect(panel.getByRole('button', { name: 'Apagar' })).toHaveProperty('disabled', true);
    expect(panel.getByText(/\/rename/)).toBeDefined();
  });

  it('renders the conversation as inert text, with tools collapsed', async () => {
    fakeApi(
      [row(1)],
      [
        {
          type: 'text',
          id: 'm1',
          role: 'user',
          at: '2026-01-01T10:00:00Z',
          markdown: '<img src=x onerror="alert(1)"><script>alert(2)</script> ![a](http://evil.test/p.png) **hi**',
        },
        { type: 'tool', id: 't1', name: 'Bash', input: '{}', result: '<b>output</b>' },
      ],
    );
    const { user, panel } = await open('Session 1');

    expect((await panel.findByText('hi')).tagName).toBe('STRONG');
    expect(document.querySelector('img, script, b')).toBeNull();
    await user.click(panel.getByRole('button', { name: /Bash/ }));
    expect(panel.getByText('<b>output</b>')).toBeDefined();
  });

  it('shows a huge message in part until asked for the rest', async () => {
    const markdown = `start ${'x'.repeat(200000)} finish`;
    fakeApi([row(1)], [{ type: 'text', id: 'm1', role: 'user', at: '2026-01-01T10:00:00Z', markdown }]);
    const { user, panel } = await open('Session 1');

    const more = await panel.findByRole('button', { name: 'Mostrar tudo' });
    expect(panel.queryByText(/finish/)).toBeNull();
    await user.click(more);
    expect(panel.getByText(/finish/)).toBeDefined();
  });

  it('does not carry the rename field over to another account with the same id', async () => {
    fakeApi([row(1), row(1, { accountId: 'claude-work', title: 'Other' })]);
    const { user, panel } = await open('Session 1');
    await user.click(panel.getByRole('button', { name: 'Renomear' }));

    await user.click(panel.getByRole('button', { name: 'Próxima sessão' }));

    expect(await screen.findByRole('heading', { name: 'Other' })).toBeDefined();
    expect(screen.queryByRole('textbox', { name: 'Nome da sessão' })).toBeNull();
  });

  it('renders only part of a long conversation, starting at the end', async () => {
    const items = Array.from({ length: 2000 }, (_, i) => ({
      type: 'text' as const,
      id: `m${i}`,
      role: 'claude' as const,
      at: '2026-01-01T10:00:00Z',
      markdown: `message ${i}`,
    }));
    fakeApi([row(1)], items);
    const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollTo');
    const { panel } = await open('Session 1');

    await panel.findByRole('region', { name: 'Mensagens' });

    await waitFor(() => expect(scrolled).toHaveBeenCalled());
    expect(panel.queryAllByText(/^message/).length).toBeLessThan(100);
  });

  it('finds a term inside the conversation and keeps only my requests on demand', async () => {
    const text = (id: string, role: 'user' | 'claude', markdown: string) => ({ type: 'text' as const, id, role, at: '2026-01-01T10:00:00Z', markdown });
    fakeApi([row(1)], [text('a', 'user', 'alpha request'), text('b', 'claude', 'beta answer'), text('c', 'user', 'gamma request')]);
    const { user, panel } = await open('Session 1');

    await user.type(await panel.findByRole('textbox', { name: 'Buscar nesta conversa' }), 'request');
    expect(panel.getByText('1 de 2')).toBeDefined();
    await user.click(panel.getByRole('button', { name: 'Só meus pedidos' }));

    expect(panel.queryByText('beta answer')).toBeNull();
  });

  it('shows every folder with its branch and every linked pull request', async () => {
    fakeApi([
      row(1, {
        folders: [
          { path: '/p/web', folder: 'web', branch: 'feat/a', recorded: false },
          { path: '/p/api', folder: 'api', branch: 'main', recorded: false },
        ],
        prs: [
          { url: 'https://github.com/o/web/pull/1', repo: 'web', number: 1 },
          { url: 'https://github.com/o/api/pull/2', repo: 'api', number: 2 },
        ],
      }),
    ]);
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('button', { name: '2 PRs' })).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Session 1' }));
    const panel = within(await screen.findByRole('main', { name: 'Detalhe da sessão' }));

    expect(panel.getAllByRole('button', { name: 'Copiar branch' })).toHaveLength(2);
    expect(panel.getByRole('link', { name: 'web #1' }).getAttribute('href')).toBe('https://github.com/o/web/pull/1');
    await user.click(panel.getAllByRole('button', { name: 'Copiar link do PR' })[1] as HTMLElement);
    expect(await navigator.clipboard.readText()).toBe('https://github.com/o/api/pull/2');
  });

  it('shows the summary in sections and flags it as outdated', async () => {
    fakeApi([row(1, { summary: { text: 'Pedido\n- Fix login.\n\nPendente\n- Deploy.', outdated: true } })]);
    const { panel } = await open('Session 1');

    expect(panel.getByRole('heading', { name: 'Pedido' })).toBeDefined();
    expect(panel.getByRole('heading', { name: 'Pendente' })).toBeDefined();
    expect(panel.getByText('Fix login.')).toBeDefined();
    expect(panel.getByText('Desatualizado')).toBeDefined();
  });

  it('goes back to the list with the browser back button', async () => {
    fakeApi([row(1)]);
    await open('Session 1');

    window.history.back();

    await waitFor(() => expect(screen.queryByRole('main', { name: 'Detalhe da sessão' })).toBeNull());
    expect(window.location.search).toBe('');
  });

  it('filters by a day of the week chart', async () => {
    const today = new Date();
    fakeApi([row(1, { lastActivityAt: today.toISOString() })]);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Hoje' }));

    expect(window.location.search).toContain('period=custom');
    expect(await screen.findByRole('button', { name: /^Remover filtro Dia / })).toBeDefined();
  });

  it('opens the conversation at the search match', async () => {
    const items = Array.from({ length: 500 }, (_, i) => ({
      type: 'text' as const,
      id: `m${i}`,
      role: 'user' as const,
      at: '2026-01-01T10:00:00Z',
      markdown: `message ${i}`,
    }));
    fakeApi([row(1, { snippet: { itemId: 'm400', before: 'before ', match: 'found', after: ' after' } })], items);
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /found/ }));

    const panel = within(await screen.findByRole('main', { name: 'Detalhe da sessão' }));
    expect(await panel.findByRole('textbox', { name: 'Buscar nesta conversa' })).toBeDefined();
  });
});
