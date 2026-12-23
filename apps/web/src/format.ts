import { isEqual, isNil, upperFirst } from 'lodash-es';

const ABSENT = '—';

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' });

export function formatDuration(ms?: number): string {
  if (isNil(ms)) return ABSENT;
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return `${Math.round(ms / 1000)}s`;
  if (minutes < 60) return `${minutes}min`;
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
}

export function formatTokens(tokens?: number): string {
  if (isNil(tokens)) return ABSENT;
  if (tokens < 1000) return String(tokens);
  if (tokens < 1000000) return `${decimal.format(tokens / 1000)}k`;
  return `${decimal.format(tokens / 1000000)}M`;
}

export const formatUsd = (usd?: number): string => (isNil(usd) ? ABSENT : `$${usd.toFixed(2)}`);

export const formatDateTime = (iso?: string): string => (isNil(iso) ? ABSENT : dateTime.format(new Date(iso)));

export const formatTime = (iso?: string): string => (iso ? time.format(new Date(iso)) : '');

/** `claude-opus-5-6` vira `Opus 5.6`. */
export function formatModel(model?: string): string {
  if (isNil(model)) return ABSENT;
  const [family = model, ...version] = model
    .replace(/^claude-/, '')
    .replace(/\[.*\]$/, '')
    .replace(/-\d{8}$/, '')
    .split('-');
  return `${upperFirst(family)} ${version.join('.')}`.trim();
}

export const projectName = (path?: string): string => path?.split('/').filter(Boolean).pop() ?? ABSENT;

export const plural = (count: number, one: string, many: string): string => `${count} ${count > 1 || !count ? many : one}`;

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const dayAndMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

/** Data local no formato `aaaa-mm-dd`, o mesmo dos filtros de período. */
export const dayKey = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');

export const daysAgo = (now: Date, days: number): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

export function formatDay(iso?: string, now = new Date()): string {
  if (isNil(iso)) return 'Sem data';
  const date = new Date(iso);
  const key = dayKey(date);
  if (isEqual(key, dayKey(now))) return 'Hoje';
  if (isEqual(key, dayKey(daysAgo(now, 1)))) return 'Ontem';
  if (date < daysAgo(now, 6)) return dayAndMonth.format(date);
  return `${upperFirst(weekday.format(date).replace('.', ''))}, ${date.getDate()}`;
}

export const stripAccentsAndCase = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
