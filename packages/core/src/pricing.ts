import { isEqual } from 'lodash-es';
import type { Usage } from './schemas';

/** Tabela de https://platform.claude.com/docs/en/about-claude/pricing, em USD por milhão de tokens. */
export const PRICES_DATE = '2026-12-22';

const tokenPrices = (input: number, cacheWrite5m: number, cacheWrite1h: number, cacheRead: number, output: number): Usage => ({
  input,
  output,
  cacheRead,
  cacheWrite5m,
  cacheWrite1h,
});

const fable52 = tokenPrices(8, 10, 16, 0.2, 40);
const fable5x = tokenPrices(10, 12.5, 20, 0.25, 50);
const fable5 = tokenPrices(10, 12.5, 20, 1, 50);
const opus55 = tokenPrices(4, 5, 8, 0.2, 20);
const opus5 = tokenPrices(5, 6.25, 10, 0.5, 25);
const opus4 = tokenPrices(15, 18.75, 30, 1.5, 75);
const sonnet55 = tokenPrices(2, 2.5, 4, 0.1, 10);
const sonnet4 = tokenPrices(3, 3.75, 6, 0.3, 15);

export const PRICES: Record<string, Usage> = {
  'claude-fable-5-2': fable52,
  'claude-mythos-5-2': fable52,
  'claude-fable-5-1': fable5x,
  'claude-mythos-5-1': fable5x,
  'claude-fable-5': fable5,
  'claude-mythos-5': fable5,
  'claude-opus-5-6': opus55,
  'claude-opus-5-5': opus55,
  'claude-opus-5': opus5,
  'claude-opus-4-8': opus5,
  'claude-opus-4-7': opus5,
  'claude-opus-4-6': opus5,
  'claude-opus-4-5': opus5,
  'claude-opus-4-1': opus4,
  'claude-opus-4': opus4,
  'claude-sonnet-5-6': sonnet55,
  'claude-sonnet-5-5': sonnet55,
  'claude-sonnet-5': tokenPrices(2, 2.5, 4, 0.2, 10),
  'claude-sonnet-4-6': sonnet4,
  'claude-sonnet-4-5': sonnet4,
  'claude-sonnet-4': sonnet4,
  'claude-haiku-5-5': tokenPrices(0.1, 0.125, 0.2, 0.01, 0.5),
  'claude-haiku-5-5>100k': tokenPrices(0.5, 0.625, 1, 0.05, 2.5),
  'claude-haiku-4-5': tokenPrices(1, 1.25, 2, 0.1, 5),
  'claude-fable-5-2|fast': tokenPrices(16, 20, 32, 0.4, 80),
  'claude-opus-5-6|fast': tokenPrices(8, 10, 16, 0.4, 40),
  'claude-opus-5-5|fast': tokenPrices(8, 10, 16, 0.4, 40),
  'claude-opus-5|fast': tokenPrices(10, 12.5, 20, 1, 50),
};

const LONG_PROMPT_TOKENS = 100000;

/** Chave de preço de uma resposta: o modelo e a faixa em que a requisição caiu. */
export function priceKey(model: string, request: { promptTokens: number; speed?: string }): string {
  const id = model.replace(/\[.*\]$/, '').replace(/-\d{8}$/, '');
  if (isEqual(request.speed, 'fast')) return `${id}|fast`;
  const long = `${id}>100k`;
  return request.promptTokens > LONG_PROMPT_TOKENS && long in PRICES ? long : id;
}
