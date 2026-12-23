import { every, isEmpty, isEqual, isNil, some } from 'lodash-es';
import type { ConversationItem, Snippet, TextItem } from './schemas';

const CONTEXT_BEFORE = 40;
const CONTEXT_AFTER = 80;

const isText = (item: ConversationItem): item is TextItem => isEqual(item.type, 'text');

const stripAccentsAndCase = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const normalizedTexts = new WeakMap<TextItem, string>();
const normalizedTextOf = (item: TextItem): string => {
  const cached = normalizedTexts.get(item);
  if (!isNil(cached)) return cached;
  const normalized = stripAccentsAndCase(item.markdown);
  normalizedTexts.set(item, normalized);
  return normalized;
};

export function parseQuery(query: string): string[] {
  const terms = [...query.matchAll(/"([^"]*)"|(\S+)/g)].map((match) => stripAccentsAndCase(match[1] ?? match[2] ?? '').trim());
  return terms.filter((term) => !isEmpty(term));
}

export function matchQuery(query: string, fields: string[]): boolean {
  const normalized = fields.map(stripAccentsAndCase);
  return every(parseQuery(query), (term) => some(normalized, (field) => field.includes(term)));
}

/** Como matchQuery, mas reaproveitando o texto já normalizado das mensagens. */
export function matchSession(query: string, fields: string[], items: ConversationItem[]): boolean {
  const normalized = fields.map(stripAccentsAndCase);
  const texts = items.filter(isText);
  return every(
    parseQuery(query),
    (term) => some(normalized, (field) => field.includes(term)) || some(texts, (item) => normalizedTextOf(item).includes(term)),
  );
}

/** Posição no texto original correspondente a uma posição no texto normalizado. */
function indexInOriginalText(text: string, normalizedIndex: number): number {
  let normalizedLength = 0;
  let i = 0;
  for (const char of text) {
    if (normalizedLength >= normalizedIndex) break;
    normalizedLength += stripAccentsAndCase(char).length;
    i += char.length;
  }
  return i;
}

export function findSnippet(query: string, items: ConversationItem[]) {
  const terms = parseQuery(query);
  for (const item of items) {
    if (!isText(item)) continue;
    const normalized = normalizedTextOf(item);
    const term = terms.find((candidate) => normalized.includes(candidate));
    if (isNil(term)) continue;
    const at = normalized.indexOf(term);
    const start = indexInOriginalText(item.markdown, at);
    const end = indexInOriginalText(item.markdown, at + term.length);
    const snippet: Snippet = {
      itemId: item.id,
      before: item.markdown.slice(Math.max(0, start - CONTEXT_BEFORE), start),
      match: item.markdown.slice(start, end),
      after: item.markdown.slice(end, end + CONTEXT_AFTER),
    };
    return snippet;
  }
  return;
}
