import { describe, expect, it } from 'vitest';
import { SessionKey } from '../src';

describe('SessionKey', () => {
  it('rejects a session id that is not a uuid', () => {
    expect(SessionKey.safeParse({ accountId: 'a', sessionId: '../x' }).success).toBe(false);
  });

  it('rejects an account id with a path separator', () => {
    const sessionId = 'cec0a02d-2ec7-4b92-9aca-8fbc38383ddb';
    expect(SessionKey.safeParse({ accountId: '../a', sessionId }).success).toBe(false);
  });
});
