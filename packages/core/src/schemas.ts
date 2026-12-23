import { z } from 'zod';

export const AccountId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
export const SessionId = z.guid();
export const SessionKey = z.object({ accountId: AccountId, sessionId: SessionId });
export type SessionKey = z.infer<typeof SessionKey>;

export const Account = z.object({
  id: AccountId,
  name: z.string(),
  configDir: z.string(),
  isDefault: z.boolean(),
  email: z.string().optional(),
  organization: z.string().optional(),
});
export type Account = z.infer<typeof Account>;

export const Usage = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number(),
  cacheWrite5m: z.number(),
  cacheWrite1h: z.number(),
});
export type Usage = z.infer<typeof Usage>;

export const Cost = z.object({ usd: z.number().optional(), estimated: z.boolean() });
export type Cost = z.infer<typeof Cost>;

export const TitleSource = z.enum(['custom', 'ai', 'prompt', 'none']);
export type TitleSource = z.infer<typeof TitleSource>;

export const Summary = z.object({ text: z.string(), outdated: z.boolean() });
export type Summary = z.infer<typeof Summary>;

export const Folder = z.object({
  path: z.string(),
  folder: z.string(),
  worktree: z.string().optional(),
  branch: z.string().optional(),
  recorded: z.boolean(),
});
export type Folder = z.infer<typeof Folder>;

export const PullRequest = z.object({ url: z.string(), repo: z.string(), number: z.number().optional() });
export type PullRequest = z.infer<typeof PullRequest>;

export const Session = SessionKey.extend({
  title: z.string(),
  titleSource: TitleSource,
  firstPrompt: z.string().optional(),
  lastPrompt: z.string().optional(),
  project: z.string().optional(),
  projectExists: z.boolean(),
  folders: z.array(Folder),
  models: z.array(z.string()),
  mainModel: z.string().optional(),
  startedAt: z.string().optional(),
  lastActivityAt: z.string().optional(),
  durationMs: z.number().optional(),
  responseMs: z.number().optional(),
  usage: Usage.optional(),
  cost: Cost,
  linesAdded: z.number().optional(),
  linesRemoved: z.number().optional(),
  version: z.string().optional(),
  prs: z.array(PullRequest),
  continuedIn: z.string().optional(),
  isOpen: z.boolean(),
  isEmpty: z.boolean(),
  unreadable: z.boolean(),
  summary: Summary.optional(),
});
export type Session = z.infer<typeof Session>;

export interface TextItem {
  type: 'text';
  id: string;
  role: 'user' | 'claude';
  at: string;
  markdown: string;
}
export interface ToolItem {
  type: 'tool';
  id: string;
  name: string;
  input: string;
  result?: string;
  agent?: ConversationItem[];
}
export interface CompactionItem {
  type: 'compaction';
  id: string;
  at: string;
}
export type ConversationItem = TextItem | ToolItem | CompactionItem;

export interface Snippet {
  itemId: string;
  before: string;
  match: string;
  after: string;
}
export type SessionRow = Session & { snippet?: Snippet };

export interface Totals {
  count: number;
  tokens?: number;
  usd?: number;
  estimated: boolean;
}

export interface SessionList {
  sessions: SessionRow[];
  totals: Totals;
  hiddenEmpty: number;
  unreadableAccounts: string[];
  facets: { projects: string[]; branches: string[]; models: string[] };
}

export interface DeleteResult {
  key: SessionKey;
  ok: boolean;
  error?: string;
}
