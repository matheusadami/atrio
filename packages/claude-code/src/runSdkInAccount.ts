import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { last } from 'lodash-es';
import type { Account } from '@atrio/core';
import { environmentForAccount } from './accountEnvironment';

const run = promisify(execFile);
const worker = fileURLToPath(new URL('./sdkWorker.ts', import.meta.url));
const typescriptLoader = import.meta.resolve('tsx');

/** O SDK escolhe a conta por variável de ambiente do processo, por isso cada operação tem o seu. */
export async function runSdkInAccount(account: Account, args: string[]): Promise<void> {
  try {
    await run(process.execPath, ['--import', typescriptLoader, worker, ...args], {
      env: environmentForAccount(account),
      timeout: 30000,
    });
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? '';
    const reason = last(stderr.split('\n').filter((line) => /^\w*Error:/.test(line)));
    throw new Error(reason ?? 'O Claude Code não concluiu a operação.', { cause: error });
  }
}
