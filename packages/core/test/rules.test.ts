import { describe, expect, it } from 'vitest';
import {
  applyFilters,
  computeCost,
  estimateUsd,
  filtersFromParams,
  filtersToParams,
  findSnippet,
  matchQuery,
  priceKey,
  resolveTitle,
  totals,
  type ConversationItem,
  type Session,
  type Usage,
} from '../src';

const usage = (over: Partial<Usage> = {}): Usage => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  ...over,
});

describe('resolveTitle', () => {
  it('prefers custom, then ai, then first prompt, then a fallback', () => {
    expect(resolveTitle({ custom: 'C', ai: 'A', firstPrompt: 'P' })).toEqual({ title: 'C', source: 'custom' });
    expect(resolveTitle({ ai: 'A', firstPrompt: 'P' })).toEqual({ title: 'A', source: 'ai' });
    expect(resolveTitle({ firstPrompt: 'P' })).toEqual({ title: 'P', source: 'prompt' });
    expect(resolveTitle({})).toEqual({ title: 'Sem título', source: 'none' });
  });

  it('shortens a long first prompt to one line', () => {
    const { title } = resolveTitle({ firstPrompt: `line one\nline two ${'x'.repeat(200)}` });
    expect(title).not.toContain('\n');
    expect(title.length).toBeLessThanOrEqual(80);
  });
});

describe('cost', () => {
  const oneDollar = { 'claude-sonnet-5-6': usage({ output: 100000 }) };

  it('uses the recorded total when nothing came after it', () => {
    expect(computeCost({ recordedUsd: 2, unrecorded: {}, all: oneDollar })).toEqual({ usd: 2, estimated: false });
  });

  it('adds the estimate of later responses and flags it', () => {
    expect(computeCost({ recordedUsd: 2, unrecorded: oneDollar, all: oneDollar })).toEqual({ usd: 3, estimated: true });
  });

  it('estimates everything without a recorded total', () => {
    expect(computeCost({ unrecorded: oneDollar, all: oneDollar })).toEqual({ usd: 1, estimated: true });
  });

  it('shows no value instead of a partial one for an unknown model', () => {
    const all = { ...oneDollar, 'claude-unknown': usage({ output: 1 }) };
    expect(computeCost({ unrecorded: all, all }).usd).toBeUndefined();
    expect(computeCost({ recordedUsd: 2, unrecorded: all, all }).usd).toBeUndefined();
  });

  it('has no value when there was no usage at all', () => {
    expect(computeCost({ unrecorded: {}, all: {} })).toEqual({ estimated: false });
  });

  it('prices every token kind, ignoring date and context suffixes of the model id', () => {
    const each = usage({ input: 1e6, output: 1e6, cacheRead: 1e6, cacheWrite5m: 1e6, cacheWrite1h: 1e6 });
    expect(estimateUsd({ 'claude-haiku-4-5-20251001': each })).toBeCloseTo(1 + 5 + 0.1 + 1.25 + 2);
  });

  it('charges the long prompt and fast mode tiers', () => {
    const million = usage({ output: 1e6 });
    expect(estimateUsd({ [priceKey('claude-haiku-5-5', { promptTokens: 100001 })]: million })).toBeCloseTo(2.5);
    expect(estimateUsd({ [priceKey('claude-haiku-5-5', { promptTokens: 100000 })]: million })).toBeCloseTo(0.5);
    expect(estimateUsd({ [priceKey('claude-opus-5-6', { promptTokens: 1, speed: 'fast' })]: million })).toBeCloseTo(40);
  });
});

const items: ConversationItem[] = [
  { type: 'tool', id: 't', name: 'Bash', input: 'secret', result: 'secret' },
  { type: 'text', id: 'm1', role: 'user', at: '2026-01-01T00:00:00Z', markdown: 'The Café session expired' },
];

describe('search', () => {
  it('ignores case and accents', () => {
    expect(matchQuery('cafe', ['My Café'])).toBe(true);
  });

  it('requires every word, and the exact phrase when quoted', () => {
    expect(matchQuery('login database', ['login', 'database'])).toBe(true);
    expect(matchQuery('login database', ['login'])).toBe(false);
    expect(matchQuery('"a b"', ['b a'])).toBe(false);
    expect(matchQuery('"a b"', ['x a b'])).toBe(true);
  });

  it('returns the highlighted excerpt from the original text, never from tools', () => {
    expect(findSnippet('cafe', items)).toEqual({ itemId: 'm1', before: 'The ', match: 'Café', after: ' session expired' });
    expect(findSnippet('secret', items)).toBeUndefined();
  });
});

const session = (over: Partial<Session> = {}): Session => ({
  accountId: 'claude-a',
  sessionId: '00000000-0000-4000-8000-000000000001',
  title: 't',
  titleSource: 'ai',
  projectExists: true,
  models: [],
  cost: { estimated: false },
  folders: [],
  prs: [],
  isOpen: false,
  isEmpty: false,
  unreadable: false,
  ...over,
});

describe('filters', () => {
  const now = new Date(2026, 11, 22, 15, 0);
  const rich = session({
    title: 'rich',
    accountId: 'claude-b',
    project: '/p/x',
    folders: [
      { path: '/p/x', folder: 'x', branch: 'main', recorded: false },
      { path: '/p/y', folder: 'y', branch: 'dev', recorded: false },
    ],
    models: ['m1', 'm2'],
    lastActivityAt: new Date(2026, 11, 22, 9, 0).toISOString(),
    cost: { usd: 5, estimated: true },
    durationMs: 3600000,
    isOpen: true,
    prs: [{ url: 'https://x', repo: 'x', number: 1 }],
    summary: { text: 's', outdated: false },
    usage: usage({ input: 1, output: 2, cacheRead: 3, cacheWrite5m: 4, cacheWrite1h: 5 }),
  });
  const poor = session({ title: 'poor', lastActivityAt: new Date(2026, 10, 1).toISOString() });
  const empty = session({ title: 'empty', isEmpty: true });
  const all = [rich, poor, empty];
  const names = (f: Parameters<typeof applyFilters>[1]) => applyFilters(all, f, now).map((s) => s.title);

  it('hides empty sessions unless asked for them', () => {
    expect(names({})).toEqual(['rich', 'poor']);
    expect(names({ empty: true })).toEqual(['empty']);
  });

  it.each([
    ['account', { accounts: ['claude-b'] }],
    ['project', { projects: ['/p/x'] }],
    ['branch', { branches: ['dev'] }],
    ['model', { models: ['m2'] }],
    ['today', { period: 'today' as const }],
    ['7 days', { period: '7d' as const }],
    ['30 days', { period: '30d' as const }],
    ['custom range', { period: 'custom' as const, from: '2026-12-22', to: '2026-12-22' }],
    ['min cost', { minUsd: 1 }],
    ['max cost', { minUsd: 4, maxUsd: 6 }],
    ['min duration', { minDurationMs: 1 }],
    ['max duration', { maxDurationMs: 3600000 }],
    ['open', { open: true }],
    ['summarized', { summarized: true }],
    ['with PR', { pr: true }],
    ['combined', { accounts: ['claude-b'], branches: ['dev'], open: true, minUsd: 1 }],
  ])('filters by %s', (_, filters) => {
    expect(names(filters)).toEqual(['rich']);
  });

  it('survives a round trip through the URL', () => {
    const filters = { accounts: ['a', 'b'], period: 'custom' as const, from: '2026-01-01', minUsd: 1.5, open: true };
    expect(filtersFromParams(filtersToParams(filters))).toEqual(filters);
  });

  it('ignores junk in the URL', () => {
    expect(filtersFromParams(new URLSearchParams('minUsd=abc&period=zzz&open=no'))).toEqual({});
  });

  it('leaves totals absent instead of zero when there is no data', () => {
    expect(totals([poor])).toEqual({ count: 1, estimated: false });
  });

  it('totals tokens and cost, flagged when any part is estimated', () => {
    expect(totals([rich, poor])).toEqual({ count: 2, tokens: 15, usd: 5, estimated: true });
  });
});
