import { readFile } from 'node:fs/promises';
import { camelCase, isArray, isPlainObject, mapValues } from 'lodash-es';

/** Valores cujas chaves são dados (IDs de modelo, argumentos de ferramenta) e não nomes de propriedade. */
const OPAQUE_KEYS = new Set(['input', 'modelUsage']);

export function camelizeKeys(value: unknown): unknown {
  if (isArray(value)) return value.map(camelizeKeys);
  if (!isPlainObject(value)) return value;
  const entries = Object.entries(value as Record<string, unknown>).map(([key, child]) => [
    key.includes('_') ? camelCase(key) : key,
    OPAQUE_KEYS.has(key) ? child : camelizeKeys(child),
  ]);
  return Object.fromEntries(entries);
}

/** Lê um JSON já em camelCase; sem retorno se o arquivo não existir ou for inválido. */
export async function readJson(path: string) {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
    return mapValues({ value: parsed }, camelizeKeys).value;
  } catch {
    return;
  }
}
