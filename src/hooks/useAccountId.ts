/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { chosenCalendarAccount, fallbackAccountName, resolveAccountId } from '@/services/jmap/client';
import { useAuthStore } from '@/stores/authStore';
import { useSchemaStore } from '@/stores/schemaStore';

export function useResolvedAccountId(objectType: string): string | null {
  useSchemaStore((s) => s.schema);
  return useAuthStore((s) => resolveAccountId(objectType, s));
}

export function useFallbackAccountName(objectType: string): string | null {
  useSchemaStore((s) => s.schema);
  return useAuthStore((s) => fallbackAccountName(objectType, s));
}

export function useDelegatedAccountName(objectType: string): string | null {
  useSchemaStore((s) => s.schema);
  return useAuthStore((s) => {
    const chosen = chosenCalendarAccount(objectType, s);
    return chosen ? s.accounts[chosen].name || chosen : null;
  });
}
