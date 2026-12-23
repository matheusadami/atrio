import { compact, findLast, findLastIndex, first, isEmpty, isEqual, isNil, last, max, sortBy, sumBy, uniq, uniqBy } from 'lodash-es';
import {
  USAGE_KEYS,
  computeCost,
  estimateUsd,
  priceKey,
  resolveTitle,
  tokenCount,
  type PullRequest,
  type Session,
  type TextItem,
  type Usage,
} from '@atrio/core';
import type { WorkingDirectory } from './folders';
import type { Line } from './lines';
import { isSynthetic, textItems } from './visible';

export type SessionData = Omit<Session, 'accountId' | 'sessionId' | 'isOpen' | 'projectExists' | 'summary' | 'folders'>;

export interface Transcript {
  data: SessionData;
  items: TextItem[];
  directories: WorkingDirectory[];
}

interface Response {
  model: string;
  key: string;
  usage: Usage;
  recorded: boolean;
}

const PROMPT_LIMIT = 2000;

function usageOf(line: Line): Usage {
  const raw = line.message?.usage;
  const split = raw?.cacheCreation;
  return {
    input: raw?.inputTokens ?? 0,
    output: raw?.outputTokens ?? 0,
    cacheRead: raw?.cacheReadInputTokens ?? 0,
    cacheWrite5m: split?.ephemeral5MInputTokens ?? (isNil(split) ? (raw?.cacheCreationInputTokens ?? 0) : 0),
    cacheWrite1h: split?.ephemeral1HInputTokens ?? 0,
  };
}

/** Uma resposta ocupa várias linhas com o mesmo message.id: vale a última medida, na posição da primeira. */
function recordResponseUsage(responses: Map<string, Response>, line: Line, recorded: boolean): void {
  const { model, id, usage: raw } = line.message ?? {};
  if (!isEqual(line.type, 'assistant') || isNil(model) || isNil(raw) || isSynthetic(line)) return;
  const key = id ?? line.uuid ?? '';
  const usage = usageOf(line);
  const promptTokens = usage.input + usage.cacheRead + usage.cacheWrite5m + usage.cacheWrite1h;
  responses.set(key, {
    model,
    key: priceKey(model, { promptTokens, speed: raw.speed }),
    usage,
    recorded: responses.get(key)?.recorded ?? recorded,
  });
}

function sumUsage(usages: Usage[]): Usage {
  return Object.fromEntries(USAGE_KEYS.map((kind) => [kind, sumBy(usages, kind)])) as Record<keyof Usage, number>;
}

function usageByPriceKey(responses: Response[]): Record<string, Usage> {
  const keys = uniq(responses.map((response) => response.key));
  return Object.fromEntries(
    keys.map((key) => [key, sumUsage(responses.filter((r) => isEqual(r.key, key)).map((r) => r.usage))]),
  );
}

function costliestModel(responses: Response[]) {
  const spendingOf = (model: string) => {
    const own = responses.filter((response) => isEqual(response.model, model));
    return { usd: estimateUsd(usageByPriceKey(own)) ?? 0, tokens: tokenCount(sumUsage(own.map((r) => r.usage))) };
  };
  return last(sortBy(uniq(responses.map((r) => r.model)), [(m) => spendingOf(m).usd, (m) => spendingOf(m).tokens]));
}

function elapsedMs(from?: string, to?: string) {
  if (isNil(from) || isNil(to)) return;
  return new Date(to).getTime() - new Date(from).getTime();
}

/** Horário em que o total foi gravado: o registro não tem carimbo, mas tem início e duração. */
function recordTime(until: Line[], record?: Line): string {
  const previous = findLast(until, (line) => !isNil(line.timestamp))?.timestamp ?? '';
  if (isNil(record?.startTime) || isNil(record.totalDuration)) return previous;
  return max([previous, new Date(record.startTime + record.totalDuration).toISOString()]) ?? previous;
}

/** Pastas visitadas, da usada por último à mais antiga, com a última branch registrada em cada uma. */
function workingDirectories(lines: Line[]): WorkingDirectory[] {
  const found = new Map<string, WorkingDirectory>();
  for (const { cwd, gitBranch } of [...lines].reverse()) {
    if (isNil(cwd)) continue;
    const directory = found.get(cwd) ?? { path: cwd };
    if (isNil(directory.branch) && !isNil(gitBranch) && !isEqual(gitBranch, 'HEAD')) directory.branch = gitBranch;
    found.set(cwd, directory);
  }
  return [...found.values()];
}

function pullRequests(lines: Line[]): PullRequest[] {
  const found = lines.flatMap(({ type, prUrl, prNumber, prRepository }): PullRequest[] => {
    if (!isEqual(type, 'pr-link') || !prUrl?.startsWith('https://')) return [];
    const path = new URL(prUrl).pathname.split('/');
    const repo = last(prRepository?.split('/')) ?? path[2] ?? prUrl;
    return [{ url: prUrl, repo, number: prNumber }];
  });
  return uniqBy(found, 'url');
}

export function summarizeTranscript(main: Line[], subagents: Line[]): Transcript {
  const costIndex = findLastIndex(main, (line) => isEqual(line.type, 'cost-state'));
  const record = main[costIndex];
  const trusted = !isNil(record?.totalCostUSD) && !record.hasUnknownModelCost;
  const recordedAt = recordTime(main.slice(0, costIndex + 1), record);

  const responses = new Map<string, Response>();
  main.forEach((line, i) => recordResponseUsage(responses, line, i < costIndex));
  subagents.forEach((line) => recordResponseUsage(responses, line, (line.timestamp ?? '') <= recordedAt));
  const all = [...responses.values()];

  const items = uniqBy(main.filter((line) => !line.isSidechain).flatMap(textItems), 'id');
  const prompts = items.filter((item) => isEqual(item.role, 'user')).map((item) => item.markdown.slice(0, PROMPT_LIMIT));
  const times = compact([...main, ...subagents].map((line) => line.timestamp)).sort();
  const latestValue = <K extends keyof Line>(key: K) => findLast(main, (line) => !isNil(line[key]))?.[key];
  const { title, source } = resolveTitle({
    custom: latestValue('customTitle'),
    ai: latestValue('aiTitle'),
    firstPrompt: first(prompts),
  });
  const turns = main.filter((line) => isEqual(line.subtype, 'turn_duration'));

  return {
    items,
    directories: workingDirectories(main),
    data: {
      title,
      titleSource: source,
      firstPrompt: first(prompts),
      lastPrompt: last(prompts),
      project: main.find((line) => !isNil(line.cwd))?.cwd,
      models: uniq(all.map((response) => response.model)),
      mainModel: costliestModel(all),
      startedAt: first(times),
      lastActivityAt: last(times),
      durationMs: elapsedMs(first(times), last(times)),
      responseMs: isEmpty(turns) ? undefined : sumBy(turns, (line) => line.durationMs ?? 0),
      usage: isEmpty(all) ? undefined : sumUsage(all.map((response) => response.usage)),
      cost: computeCost({
        recordedUsd: trusted ? record.totalCostUSD : undefined,
        unrecorded: usageByPriceKey(all.filter((response) => !response.recorded)),
        all: usageByPriceKey(all),
      }),
      linesAdded: record?.totalLinesAdded,
      linesRemoved: record?.totalLinesRemoved,
      version: latestValue('version'),
      prs: pullRequests(main),
      continuedIn: latestValue('continuedInSessionId'),
      isEmpty: isEmpty(all),
      unreadable: false,
    },
  };
}

export const unreadableData = (modifiedAt: string): SessionData => ({
  title: resolveTitle({}).title,
  titleSource: 'none',
  lastActivityAt: modifiedAt,
  models: [],
  prs: [],
  cost: { estimated: false },
  isEmpty: false,
  unreadable: true,
});
