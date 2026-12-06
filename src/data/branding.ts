/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useQuery } from '@tanstack/react-query';
import { brandingKeys } from '@/data/keys';
import { cachedBranding, fetchBranding, type PublicBrand } from '@/services/branding';
import { useAuthStore } from '@/stores/authStore';

const BRAND_STALE_TIME = 5 * 60 * 1000;

export function brandDomain(accountName: string | null | undefined): string | null {
  if (!accountName) return null;
  const at = accountName.lastIndexOf('@');
  if (at < 0 || at === accountName.length - 1) return null;
  return accountName.slice(at + 1).toLowerCase();
}

export function useBrandDomain(): string | null {
  return useAuthStore((s) => {
    const id = s.primaryAccountId;
    const account = id && Object.hasOwn(s.accounts, id) ? s.accounts[id] : null;
    return brandDomain(account?.name);
  });
}

export interface BrandState {
  brand: PublicBrand | null;
  loading: boolean;
}

export function useBrand(): BrandState {
  const domain = useBrandDomain();
  const query = useQuery({
    queryKey: brandingKeys.resolved(domain),
    queryFn: ({ signal }) => fetchBranding(domain, signal),
    staleTime: BRAND_STALE_TIME,
    initialData: () => cachedBranding(domain) ?? undefined,
    initialDataUpdatedAt: 0,
    placeholderData: (previous) => previous,
  });
  return { brand: query.data ?? null, loading: query.isPending };
}
