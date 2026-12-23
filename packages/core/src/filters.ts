import { compact, includes, intersection, isEmpty, isEqual, isNil, isNumber, omitBy, some, sum } from 'lodash-es';
import { z } from 'zod';
import { tokenCount } from './cost';
import type { Session, Totals } from './schemas';

export const Period = z.enum(['today', '7d', '30d', 'custom']);
export type Period = z.infer<typeof Period>;

export interface Filters {
  accounts?: string[];
  projects?: string[];
  branches?: string[];
  models?: string[];
  period?: Period;
  from?: string;
  to?: string;
  minUsd?: number;
  maxUsd?: number;
  minDurationMs?: number;
  maxDurationMs?: number;
  open?: boolean;
  summarized?: boolean;
  pr?: boolean;
  empty?: boolean;
}

const LISTS = ['accounts', 'projects', 'branches', 'models'] as const;
const NUMBERS = ['minUsd', 'maxUsd', 'minDurationMs', 'maxDurationMs'] as const;
const FLAGS = ['open', 'summarized', 'pr', 'empty'] as const;
const DATES = ['from', 'to'] as const;
export const FILTER_KEYS = [...LISTS, 'period', ...DATES, ...NUMBERS, ...FLAGS] as const;

export function filtersFromParams(params: URLSearchParams): Filters {
  const filters: Filters = {};
  for (const key of LISTS) {
    const values = params.getAll(key).filter((value) => !isEmpty(value));
    if (!isEmpty(values)) filters[key] = values;
  }
  for (const key of NUMBERS) {
    const value = params.get(key);
    if (!isEmpty(value) && Number.isFinite(Number(value))) filters[key] = Number(value);
  }
  for (const key of FLAGS) if (isEqual(params.get(key), 'true')) filters[key] = true;
  for (const key of DATES) {
    const value = z.iso.date().safeParse(params.get(key));
    if (value.success) filters[key] = value.data;
  }
  const period = Period.safeParse(params.get('period'));
  if (period.success) filters.period = period.data;
  return filters;
}

export function filtersToParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(omitBy(filters, isNil))) {
    for (const entry of [value].flat()) if (!isEqual(entry, false)) params.append(key, String(entry));
  }
  return params;
}

const localDay = (date: string): Date => new Date(`${date}T00:00:00`);

function periodRange(filters: Filters, now: Date): [Date?, Date?] {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysAgo = (days: number) => new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() - days);
  if (isEqual(filters.period, 'today')) return [midnight];
  if (isEqual(filters.period, '7d')) return [daysAgo(6)];
  if (isEqual(filters.period, '30d')) return [daysAgo(29)];
  if (!isEqual(filters.period, 'custom')) return [];
  const to = isNil(filters.to) ? undefined : localDay(filters.to);
  to?.setDate(to.getDate() + 1);
  return [isNil(filters.from) ? undefined : localDay(filters.from), to];
}

const matchesSelection = (wanted?: string[], actual?: string): boolean =>
  isEmpty(wanted) || includes(wanted, actual);

function isWithinRange(value?: number, min?: number, max?: number): boolean {
  if (isNil(min) && isNil(max)) return true;
  if (isNil(value)) return false;
  return value >= (min ?? -Infinity) && value <= (max ?? Infinity);
}

export const branchesOf = (session: Session): string[] => compact(session.folders.map((folder) => folder.branch));

export function applyFilters<T extends Session>(sessions: T[], filters: Filters, now: Date): T[] {
  const [from, to] = periodRange(filters, now);
  const inPeriod = (session: Session): boolean => {
    if (isNil(from) && isNil(to)) return true;
    if (isNil(session.lastActivityAt)) return false;
    const at = new Date(session.lastActivityAt);
    return (isNil(from) || at >= from) && (isNil(to) || at < to);
  };
  return sessions.filter(
    (session) =>
      isEqual(session.isEmpty, filters.empty ?? false) &&
      matchesSelection(filters.accounts, session.accountId) &&
      matchesSelection(filters.projects, session.project) &&
      (isEmpty(filters.branches) || !isEmpty(intersection(filters.branches, branchesOf(session)))) &&
      (isEmpty(filters.models) || !isEmpty(intersection(filters.models, session.models))) &&
      inPeriod(session) &&
      isWithinRange(session.cost.usd, filters.minUsd, filters.maxUsd) &&
      isWithinRange(session.durationMs, filters.minDurationMs, filters.maxDurationMs) &&
      (!filters.pr || !isEmpty(session.prs)) &&
      (!filters.open || session.isOpen) &&
      (!filters.summarized || !isNil(session.summary))
  );
}

export function totals(sessions: Session[]): Totals {
  const tokens = compact(sessions.map((session) => session.usage)).map(tokenCount);
  const costs = sessions.map((session) => session.cost.usd).filter(isNumber);
  return {
    count: sessions.length,
    tokens: isEmpty(tokens) ? undefined : sum(tokens),
    usd: isEmpty(costs) ? undefined : sum(costs),
    estimated: some(sessions, (session) => session.cost.estimated),
  };
}
