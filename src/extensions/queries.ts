/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { QueryKey } from '@tanstack/react-query';
import { brandingKeys } from '@/data/keys';
import type { DependentQueries } from '@/extensions/types';

export const DEPENDENT_QUERIES: readonly DependentQueries[] = [
  { objects: new Set(['x:Branding', 'x:Tenant', 'x:Domain']), queryKey: brandingKeys.all },
];

export function dependentQueryKeys(objectName: string): QueryKey[] {
  return DEPENDENT_QUERIES.filter((entry) => entry.objects.has(objectName)).map((entry) => entry.queryKey);
}
