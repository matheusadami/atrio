import { isEqual } from 'lodash-es';
import type { Account } from '@atrio/core';

const COLORS = ['var(--iris)', 'var(--tangerine)', 'var(--sea)', 'var(--berry)', 'var(--live)'];

export function accountColor(accounts: Account[], accountId: string): string {
  const i = accounts.findIndex((account) => isEqual(account.id, accountId));
  return COLORS[Math.max(0, i) % COLORS.length] as string;
}

export const accountName = (accounts: Account[], accountId: string): string =>
  accounts.find((account) => isEqual(account.id, accountId))?.name ?? accountId;
