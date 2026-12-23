import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpDown, Calendar, Cpu, Folder, GitBranch, Search, SlidersHorizontal, X } from 'lucide-react';
import { includes, isEmpty, isEqual, isNil, omit, without } from 'lodash-es';
import { Period, type Account, type Filters, type SessionList } from '@atrio/core';
import { accountName } from '../../accountColors';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { Input } from '../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { formatModel, projectName } from '../../format';
import type { SortKey } from '../../urlState';

const SEARCH_DELAY_MS = 250;
const PERIODS: Record<Period, string> = { today: 'Hoje', '7d': '7 dias', '30d': '30 dias', custom: 'Intervalo' };
const SORTS: Record<SortKey, string> = { activity: 'Mais recentes', cost: 'Maior custo', tokens: 'Mais tokens', duration: 'Maior duração' };
const FLAGS = { open: 'Aberta', summarized: 'Com resumo', pr: 'Com PR', empty: 'Vazia' } as const;
const RANGES = [
  { key: 'minUsd', label: 'Custo mínimo ($)', scale: 1 },
  { key: 'maxUsd', label: 'Custo máximo ($)', scale: 1 },
  { key: 'minDurationMs', label: 'Tempo mínimo (min)', scale: 60000 },
  { key: 'maxDurationMs', label: 'Tempo máximo (min)', scale: 60000 },
] as const;
const PILL = 'h-9 rounded-full px-3';

type ListKey = 'projects' | 'branches' | 'models';

function SearchBox({ query, onSearch }: { query: string; onSearch: (query: string) => void }) {
  const [value, setValue] = useState(query);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isEqual(value, query)) return;
    const timer = setTimeout(() => onSearch(value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value, query, onSearch]);
  useEffect(() => setValue(query), [query]);
  useEffect(() => {
    const focusOnSlash = (event: KeyboardEvent) => {
      if (!isEqual(event.key, '/') || (event.target as HTMLElement).closest('input, textarea, [role=dialog]')) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', focusOnSlash);
    return () => window.removeEventListener('keydown', focusOnSlash);
  }, []);
  return (
    <label className="relative flex min-w-56 flex-1 items-center">
      <Search className="absolute left-4 size-4 text-muted-foreground" aria-hidden />
      <input
        ref={input}
        type="search"
        aria-label="Buscar sessões e conversas"
        placeholder="Buscar em títulos e conversas"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="h-9 w-full rounded-full border bg-card pr-4 pl-11 shadow-lift outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-4 focus:ring-primary/20"
      />
    </label>
  );
}

interface Props {
  filters: Filters;
  facets: SessionList['facets'];
  accounts: Account[];
  query: string;
  sort: SortKey;
  onSearch: (query: string) => void;
  onSort: (sort: SortKey) => void;
  onChange: (filters: Filters) => void;
}

export function FilterBar({ filters, facets, accounts, query, sort, onSearch, onSort, onChange }: Props) {
  const set = (key: keyof Filters, value: string | number | boolean) =>
    onChange(isEqual(value, '') || isEqual(value, false) ? omit(filters, key) : { ...filters, [key]: value });
  const toggle = (key: ListKey, value: string) => {
    const current = filters[key] ?? [];
    onChange({ ...filters, [key]: includes(current, value) ? without(current, value) : [...current, value] });
  };
  const multi = (key: ListKey, label: string, icon: ReactNode, show: (value: string) => string) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={PILL} />}>
        {icon} {label}
        {isEmpty(filters[key]) ? null : <span className="text-primary">{filters[key]?.length}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 w-72">
        {isEmpty(facets[key]) ? <p className="p-2 text-muted-foreground">Nada a filtrar.</p> : null}
        {facets[key].map((value) => (
          <DropdownMenuCheckboxItem key={value} title={value} checked={includes(filters[key], value)} onCheckedChange={() => toggle(key, value)}>
            <span className="truncate">{show(value)}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const chips: { label: string; without: Filters }[] = [
    ...(['accounts', 'projects', 'branches', 'models'] as const).flatMap((key) =>
      (filters[key] ?? []).map((value) => ({
        label: {
          accounts: accountName(accounts, value),
          projects: projectName(value),
          branches: value,
          models: formatModel(value),
        }[key],
        without: { ...filters, [key]: without(filters[key], value) },
      })),
    ),
    ...(filters.period
      ? [
          {
            label: isEqual(filters.period, 'custom') && filters.from && isEqual(filters.from, filters.to) ? `Dia ${filters.from.split('-').reverse().join('/')}` : PERIODS[filters.period],
            without: omit(filters, 'period', 'from', 'to'),
          },
        ]
      : []),
    ...RANGES.flatMap(({ key, label, scale }) => {
      const value = filters[key];
      return isNil(value) ? [] : [{ label: `${label}: ${value / scale}`, without: omit(filters, key) }];
    }),
    ...(Object.keys(FLAGS) as (keyof typeof FLAGS)[]).flatMap((key) =>
      filters[key] ? [{ label: FLAGS[key], without: omit(filters, key) }] : [],
    ),
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox query={query} onSearch={onSearch} />
        {multi('projects', 'Projeto', <Folder />, projectName)}
        {multi('branches', 'Branch', <GitBranch />, (value) => value)}
        {multi('models', 'Modelo', <Cpu />, formatModel)}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className={PILL} />}>
            <Calendar /> {filters.period ? PERIODS[filters.period] : 'Período'}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-44">
            <DropdownMenuRadioGroup
              value={filters.period ?? ''}
              onValueChange={(value) => onChange({ ...omit(filters, 'from', 'to'), period: Period.safeParse(value).data })}
            >
              <DropdownMenuRadioItem value="">Qualquer período</DropdownMenuRadioItem>
              {Object.entries(PERIODS).map(([value, label]) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {isEqual(filters.period, 'custom')
          ? (['from', 'to'] as const).map((key) => (
              <Input
                key={key}
                type="date"
                className="h-9 w-auto rounded-full bg-card"
                aria-label={isEqual(key, 'from') ? 'De' : 'Até'}
                value={filters[key] ?? ''}
                onChange={(event) => set(key, event.target.value)}
              />
            ))
          : null}
        <Popover>
          <PopoverTrigger render={<Button variant="outline" className={PILL} />}>
            <SlidersHorizontal /> Mais
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64">
            {Object.entries(FLAGS).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 py-0.5">
                <Checkbox checked={filters[key as keyof typeof FLAGS] ?? false} onCheckedChange={(checked) => set(key as keyof typeof FLAGS, checked)} />
                {label}
              </label>
            ))}
            {RANGES.map(({ key, label, scale }) => (
              <label key={key} className="block text-xs text-muted-foreground">
                {label}
                <Input
                  type="number"
                  min="0"
                  step="any"
                  className="mt-0.5 text-foreground"
                  value={isNil(filters[key]) ? '' : filters[key] / scale}
                  onChange={(event) => set(key, event.target.value && Number(event.target.value) * scale)}
                />
              </label>
            ))}
          </PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className={PILL} />}>
            <ArrowUpDown /> {SORTS[sort]}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuRadioGroup value={sort} onValueChange={(value) => onSort(value as SortKey)}>
              {Object.entries(SORTS).map(([value, label]) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {isEmpty(chips) ? null : (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip, i) => (
            <span key={`${chip.label}-${i}`} className="inline-flex items-center gap-1 rounded-full border bg-accent py-0.5 pr-1 pl-2.5 text-xs font-medium">
              {chip.label}
              <button type="button" className="rounded-full p-0.5 hover:bg-card" aria-label={`Remover filtro ${chip.label}`} onClick={() => onChange(chip.without)}>
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
          <Button variant="ghost" size="xs" onClick={() => onChange({})}>
            Limpar filtros
          </Button>
        </div>
      )}
    </div>
  );
}
