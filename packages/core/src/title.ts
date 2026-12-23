import { isEmpty, truncate } from 'lodash-es';
import type { TitleSource } from './schemas';

const MAX_PROMPT_TITLE = 80;

export function resolveTitle(input: { custom?: string; ai?: string; firstPrompt?: string }): {
  title: string;
  source: TitleSource;
} {
  if (!isEmpty(input.custom?.trim())) return { title: input.custom as string, source: 'custom' };
  if (!isEmpty(input.ai?.trim())) return { title: input.ai as string, source: 'ai' };
  const prompt = input.firstPrompt?.replace(/\s+/g, ' ').trim();
  if (!isEmpty(prompt)) return { title: truncate(prompt, { length: MAX_PROMPT_TITLE }), source: 'prompt' };
  return { title: 'Sem título', source: 'none' };
}
