/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { EmptyValue } from '@/components/values/ScalarValues';
import { principalLabel, principalNameQuery } from '@/data/principals';
import type { ListCellProps } from '@/extensions/types';
import { useAuthStore } from '@/stores/authStore';

export function OwnerCell({ value }: ListCellProps) {
  const accountId = useAuthStore((s) => s.primaryAccountId) ?? '';
  const id = typeof value === 'string' ? value : '';
  const query = useQuery({ ...principalNameQuery(accountId, id), enabled: !!accountId && !!id });
  if (!id) return <EmptyValue variant="compact" />;
  if (query.isPending && query.fetchStatus !== 'idle') {
    return <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />;
  }
  const entry = query.data;
  return <span data-slot="owner-cell">{entry ? principalLabel(entry) : id}</span>;
}
