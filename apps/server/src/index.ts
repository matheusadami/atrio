import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app';

const home = process.env.ATRIO_HOME ?? homedir();
const port = Number(process.env.ATRIO_PORT ?? 4317);
const app = createApp({
  home,
  port,
  dataDir: join(home, '.atrio'),
  key: randomBytes(32).toString('hex'),
  webDir: fileURLToPath(new URL('../../web/dist', import.meta.url)),
});

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`Atrio em http://127.0.0.1:${port}`);
});
