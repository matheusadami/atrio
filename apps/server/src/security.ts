import type { MiddlewareHandler } from 'hono';
import { includes, isEqual, isNil } from 'lodash-es';

const CONTENT_POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'";

/** Só aceita quem chegou pelo endereço local, o que também barra DNS rebinding. */
export function localOnly(port: number): MiddlewareHandler {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  const origins = hosts.map((host) => `http://${host}`);
  return async (c, next) => {
    const origin = c.req.header('origin');
    const foreign = !includes(hosts, c.req.header('host')) || (!isNil(origin) && !includes(origins, origin));
    if (foreign) return c.json({ error: 'Origem não permitida.' }, 403);
    await next();
    c.header('content-security-policy', CONTENT_POLICY);
    c.header('x-content-type-options', 'nosniff');
    c.header('referrer-policy', 'no-referrer');
  };
}

export function requireKey(key: string): MiddlewareHandler {
  return async (c, next) => {
    if (!isEqual(c.req.header('x-atrio-key'), key)) {
      return c.json({ code: 'stale_key', error: 'O Atrio reiniciou. Recarregue a página.' }, 401);
    }
    await next();
    c.header('cache-control', 'no-store');
  };
}
