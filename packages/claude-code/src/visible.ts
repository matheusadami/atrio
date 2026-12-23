import { isArray, isEmpty, isEqual, isNil, isString } from 'lodash-es';
import type { TextItem } from '@atrio/core';
import type { Block, Line } from './lines';

const INTERNAL_TAGS = /<(system-reminder|local-command-caveat|local-command-stdout|local-command-stderr|task-notification)>[\s\S]*?<\/\1>/g;
const tagContent = (content: string, name: string) => content.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1]?.trim();

export function blocksOf(line: Line): Block[] {
  const content = line.message?.content;
  if (isString(content)) return [{ type: 'text', text: content }];
  return isArray(content) ? content : [];
}

/** O pedido digitado pelo usuário; sem retorno para mensagens internas do Claude Code. */
function userText(line: Line) {
  const internal = line.isMeta || line.isCompactSummary || line.isVisibleInTranscriptOnly;
  const kind = line.origin?.kind;
  if (internal || (!isNil(kind) && !isEqual(kind, 'human'))) return;
  const raw = blocksOf(line)
    .filter((block) => isEqual(block.type, 'text'))
    .map((block) => block.text ?? '')
    .join('\n');
  const command = raw.trimStart().startsWith('<command-') ? tagContent(raw, 'command-name') : undefined;
  if (!isNil(command)) {
    const args = tagContent(raw, 'command-args');
    if (isEmpty(args)) return;
    return `${command} ${args}`;
  }
  const visible = raw.replace(INTERNAL_TAGS, '').trim();
  if (isEmpty(visible) || visible.startsWith('[Request interrupted')) return;
  return visible;
}

export const isSynthetic = (line: Line): boolean =>
  isEqual(line.message?.model, '<synthetic>') || Boolean(line.isApiErrorMessage);

/** Mensagens de texto do usuário e do Claude presentes numa linha. */
export function textItems(line: Line): TextItem[] {
  const id = line.uuid ?? `${line.type}-${line.timestamp ?? ''}`;
  const at = line.timestamp ?? '';
  if (isEqual(line.type, 'user')) {
    const markdown = userText(line);
    return isNil(markdown) ? [] : [{ type: 'text', id, role: 'user', at, markdown }];
  }
  if (!isEqual(line.type, 'assistant') || isSynthetic(line)) return [];
  return blocksOf(line).flatMap((block, i): TextItem[] =>
    isEqual(block.type, 'text') && !isEmpty(block.text?.trim())
      ? [{ type: 'text', id: `${id}:${i}`, role: 'claude', at, markdown: block.text ?? '' }]
      : [],
  );
}
