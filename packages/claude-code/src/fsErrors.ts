import { includes } from 'lodash-es';

/** Verdadeiro só quando o caminho não existe; falta de permissão e afins não contam como ausência. */
export const isAbsent = (error: unknown): boolean =>
  includes(['ENOENT', 'ENOTDIR'], (error as NodeJS.ErrnoException).code);
