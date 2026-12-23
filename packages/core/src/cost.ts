import { isEmpty, isEqual, isNil, sumBy } from 'lodash-es';
import { PRICES, priceKey } from './pricing';
import type { Cost, Usage } from './schemas';

export const USAGE_KEYS = ['input', 'output', 'cacheRead', 'cacheWrite5m', 'cacheWrite1h'] as const;

export const tokenCount = (usage: Usage): number => sumBy(USAGE_KEYS, (key) => usage[key]);

/**
 * Estimativa em dólar. Indefinida se algum modelo não tiver preço.
 * Aceita tanto chaves de preço quanto IDs de modelo, que podem trazer sufixo de data.
 */
export function estimateUsd(byModel: Record<string, Usage>) {
  let total = 0;
  for (const [key, usage] of Object.entries(byModel)) {
    const price = PRICES[key] ?? PRICES[priceKey(key, { promptTokens: 0 })];
    if (isEqual(tokenCount(usage), 0)) continue;
    if (isNil(price)) return;
    total += sumBy(USAGE_KEYS, (kind) => (usage[kind] * price[kind]) / 1000000);
  }
  return total;
}

export function computeCost(input: {
  recordedUsd?: number;
  unrecorded: Record<string, Usage>;
  all: Record<string, Usage>;
}): Cost {
  const { recordedUsd, unrecorded, all } = input;
  if (isNil(recordedUsd)) {
    if (isEmpty(all)) return { estimated: false };
    const usd = estimateUsd(all);
    return isNil(usd) ? { estimated: true } : { usd, estimated: true };
  }
  if (isEmpty(unrecorded)) return { usd: recordedUsd, estimated: false };
  const tail = estimateUsd(unrecorded);
  return isNil(tail) ? { estimated: true } : { usd: recordedUsd + tail, estimated: true };
}
