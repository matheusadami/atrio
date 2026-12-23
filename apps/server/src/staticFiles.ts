import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import type { Handler } from 'hono';
import { isEqual } from 'lodash-es';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

/** Serve o build do web e entrega a chave desta inicialização dentro do index.html. */
export function staticFiles(webDir: string, key: string): Handler {
  return async (c) => {
    const requested = normalize(decodeURIComponent(c.req.path));
    const name = isEqual(requested, '/') ? '/index.html' : requested;
    const type = TYPES[extname(name)];
    try {
      const body = await readFile(join(webDir, name));
      if (isEqual(name, '/index.html')) {
        c.header('cache-control', 'no-store');
        return c.html(body.toString('utf8').replace('__ATRIO_KEY__', key));
      }
      return c.body(new Uint8Array(body), 200, { 'content-type': type ?? 'application/octet-stream' });
    } catch {
      return c.text('Não encontrado.', 404);
    }
  };
}
