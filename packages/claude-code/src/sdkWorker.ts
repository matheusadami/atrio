import { deleteSession, renameSession } from '@anthropic-ai/claude-agent-sdk';
import { isEqual } from 'lodash-es';

const [operation = '', sessionId = '', title = ''] = process.argv.slice(2);

if (isEqual(operation, 'rename')) await renameSession(sessionId, title);
else if (isEqual(operation, 'delete')) await deleteSession(sessionId);
else throw new Error(`Operação desconhecida: ${operation}`);
