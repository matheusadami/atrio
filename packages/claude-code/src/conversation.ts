import { isArray, isEqual, isNil, isString, truncate, uniqBy } from 'lodash-es';
import type { Account, ConversationItem, ToolItem } from '@atrio/core';
import { z } from 'zod';
import { readJson } from './json';
import { readLines, type Block, type Line } from './lines';
import { findSessionFiles, type FileStamp } from './sessionFiles';
import { blocksOf, isSynthetic, textItems } from './visible';

const OUTPUT_LIMIT = 20000; // 20k
const AgentMeta = z.object({ toolUseId: z.string() });

const truncateOutput = (text: string): string => truncate(text, { length: OUTPUT_LIMIT, omission: '\n… (cortado)' });

function toolResultText(content: unknown): string {
  if (isString(content)) return content;
  if (!isArray(content)) return '';
  return (content as Block[]).map((block) => (isString(block.text) ? block.text : `[${block.type}]`)).join('\n');
}

function toConversationItems(lines: Line[], agents: Map<string, Line[]>): ConversationItem[] {
  const tools = new Map<string, ToolItem>();
  const items = lines.flatMap((line): ConversationItem[] => {
    if (isEqual(line.subtype, 'compact_boundary')) {
      return [{ type: 'compaction', id: line.uuid ?? line.timestamp ?? '', at: line.timestamp ?? '' }];
    }
    if (isEqual(line.type, 'user')) {
      for (const block of blocksOf(line)) {
        const tool = tools.get(block.toolUseId ?? '');
        if (isEqual(block.type, 'tool_result') && !isNil(tool)) tool.result = truncateOutput(toolResultText(block.content));
      }
      return textItems(line);
    }
    if (!isEqual(line.type, 'assistant') || isSynthetic(line)) return [];
    const texts = textItems(line);
    return blocksOf(line).flatMap((block, i): ConversationItem[] => {
      if (isEqual(block.type, 'text')) return texts.filter((item) => item.id.endsWith(`:${i}`));
      if (!isEqual(block.type, 'tool_use') || isNil(block.id)) return [];
      const nested = agents.get(block.id);
      const tool: ToolItem = {
        type: 'tool',
        id: block.id,
        name: block.name ?? 'ferramenta',
        input: truncateOutput(JSON.stringify(block.input ?? {}, null, 2)),
      };
      if (!isNil(nested)) tool.agent = toConversationItems(nested, withoutCall(agents, block.id));
      tools.set(block.id, tool);
      return [tool];
    });
  });
  return uniqBy(items, 'id');
}

/** Um subagente pode repetir a chamada que o criou; sem tirá-la, a montagem não terminaria. */
const withoutCall = (agents: Map<string, Line[]>, callId: string) =>
  new Map([...agents].filter(([id]) => !isEqual(id, callId)));

/** Conversas de subagentes, indexadas pela chamada de ferramenta que as criou. */
async function readSubagentLines(files: FileStamp[]): Promise<Map<string, Line[]>> {
  const found = await Promise.all(
    files.map(async (file): Promise<[string, Line[]][]> => {
      const meta = AgentMeta.safeParse(await readJson(file.path.replace(/\.jsonl$/, '.meta.json'))).data;
      if (isNil(meta?.toolUseId)) return [];
      return [[meta.toolUseId, await readLines(file.path).catch(() => [])]];
    }),
  );
  return new Map(found.flat());
}

export async function readConversation(account: Account, sessionId: string): Promise<ConversationItem[]> {
  const files = await findSessionFiles(account, sessionId);
  const lines = await readLines(files.main.path);
  return toConversationItems(
    lines.filter((line) => !line.isSidechain),
    await readSubagentLines(files.subagents),
  );
}
