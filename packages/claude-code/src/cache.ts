import { isEqual, isNil } from 'lodash-es';

export function createFileCache<T>() {
  const entries = new Map<string, { signature: string; value: Promise<T> }>();
  return (key: string, signature: string, computeValue: () => Promise<T>): Promise<T> => {
    const cached = entries.get(key);
    if (!isNil(cached) && isEqual(cached.signature, signature)) return cached.value;
    const value = computeValue();
    entries.set(key, { signature, value });
    return value;
  };
}
