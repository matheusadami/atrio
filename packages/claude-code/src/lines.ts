import { readFile } from 'node:fs/promises';
import { isEmpty, isNil } from 'lodash-es';
import { z } from 'zod';
import { camelizeKeys } from './json';

const optionalField = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
const optionalString = optionalField(z.string());
const optionalNumber = optionalField(z.number());

const Usage = z.looseObject({
  inputTokens: optionalNumber,
  outputTokens: optionalNumber,
  cacheReadInputTokens: optionalNumber,
  cacheCreationInputTokens: optionalNumber,
  cacheCreation: optionalField(z.looseObject({ ephemeral5MInputTokens: optionalNumber, ephemeral1HInputTokens: optionalNumber })),
  speed: optionalString,
});

const Block = z.looseObject({
  type: z.string(),
  text: optionalString,
  id: optionalString,
  name: optionalString,
  input: z.unknown().optional(),
  toolUseId: optionalString,
  content: z.unknown().optional(),
});
export type Block = z.infer<typeof Block>;

const Line = z.looseObject({
  type: z.string(),
  subtype: optionalString,
  uuid: optionalString,
  timestamp: optionalString,
  cwd: optionalString,
  gitBranch: optionalString,
  version: optionalString,
  isMeta: optionalField(z.boolean()),
  isSidechain: optionalField(z.boolean()),
  isCompactSummary: optionalField(z.boolean()),
  isVisibleInTranscriptOnly: optionalField(z.boolean()),
  isApiErrorMessage: optionalField(z.boolean()),
  origin: optionalField(z.looseObject({ kind: optionalString })),
  message: optionalField(
    z.looseObject({
      id: optionalString,
      model: optionalString,
      content: optionalField(z.union([z.string(), z.array(Block)])),
      usage: optionalField(Usage),
    }),
  ),
  durationMs: optionalNumber,
  totalCostUSD: optionalNumber,
  startTime: optionalNumber,
  totalDuration: optionalNumber,
  hasUnknownModelCost: optionalField(z.boolean()),
  totalLinesAdded: optionalNumber,
  totalLinesRemoved: optionalNumber,
  customTitle: optionalString,
  aiTitle: optionalString,
  prUrl: optionalString,
  prNumber: optionalNumber,
  prRepository: optionalString,
  continuedInSessionId: optionalString,
});
export type Line = z.infer<typeof Line>;

function parseLine(raw: string) {
  try {
    const parsed = Line.safeParse(camelizeKeys(JSON.parse(raw)));
    return parsed.data;
  } catch {
    return;
  }
}

/** Linhas inválidas ou pela metade são ignoradas; um arquivo sem nenhuma linha válida é ilegível. */
export async function readLines(path: string): Promise<Line[]> {
  const raw = (await readFile(path, 'utf8')).split('\n').filter((line) => !isEmpty(line.trim()));
  const lines = raw.map(parseLine).filter((line): line is Line => !isNil(line));
  if (isEmpty(lines) && !isEmpty(raw)) throw new Error(`Arquivo de sessão ilegível: ${path}`);
  return lines;
}
