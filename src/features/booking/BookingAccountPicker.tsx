/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { principalNamesQuery } from '@/data/principals';
import { ACCOUNT_CAPABILITY_OBJECTS } from '@/lib/permissions';
import { managementAccountId, useAuthStore, type AccountInfo } from '@/stores/authStore';
import { useResolvedAccountId } from '@/hooks/useAccountId';

const CALENDARS_CAPABILITY = ACCOUNT_CAPABILITY_OBJECTS.Calendar;
const BOOKING_PAGE = 'x:BookingPage';
const PAGE_OWNER_TYPES: ReadonlySet<string> = new Set(['individual', 'group']);

interface AccountChoice {
  id: string;
  name: string;
}

function candidateIds(
  accounts: Readonly<Record<string, AccountInfo>>,
  base: string | null,
  selected: string | null,
  refused: readonly string[],
): string[] {
  const ids: string[] = [];
  for (const [id, info] of Object.entries(accounts)) {
    if (id === base || (id !== selected && refused.includes(id))) continue;
    if (
      id === selected ||
      (!info.hasManagement && !info.isReadOnly && info.capabilities?.includes(CALENDARS_CAPABILITY))
    )
      ids.push(id);
  }
  return ids.sort();
}

export function BookingAccountPicker() {
  const { t } = useTranslation();
  const id = useId();
  const accounts = useAuthStore((s) => s.accounts);
  const primaryAccountId = useAuthStore((s) => s.primaryAccountId);
  const base = useAuthStore(managementAccountId);
  const selected = useResolvedAccountId(BOOKING_PAGE);
  const setBookingAccount = useAuthStore((s) => s.setBookingAccount);
  const refused = useAuthStore((s) => s.refusedBookingAccounts);
  const ids = candidateIds(accounts, base, selected, refused);
  const principals = useQuery({
    ...principalNamesQuery(primaryAccountId ?? '', ids),
    enabled: !!primaryAccountId && ids.length > 0,
  });
  if (!selected || !base || ids.length === 0 || principals.isPending) return null;
  const options: AccountChoice[] = [{ id: base, name: accounts[base]?.name || base }];
  const others: AccountChoice[] = [];
  for (const id of ids) {
    const type = principals.data?.get(id)?.type;
    if (id === selected || !type || PAGE_OWNER_TYPES.has(type)) others.push({ id, name: accounts[id].name || id });
  }
  if (others.length === 0) return null;
  options.push(...others.sort((a, b) => a.name.localeCompare(b.name)));
  return (
    <div className="flex items-center gap-2" data-slot="booking-account">
      <Label htmlFor={id} className="text-[13px] font-semibold">
        {t('booking.accountPicker', 'Account')}
      </Label>
      <Select value={selected} onValueChange={setBookingAccount}>
        <SelectTrigger id={id} className="min-w-0 max-w-full sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.id === primaryAccountId
                ? t('booking.accountPickerSelf', '{{name}} (you)', { name: option.name })
                : option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
