/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { DateTimeZoneContext } from '@/components/forms/formContext';
import { useOwnerTimeZone, zoneLabel } from '@/hooks/useOwnerTimeZone';
import type { FormProviderProps } from '@/extensions/types';
import { PollFormContext } from './outcome';
import { useResolvedAccountId } from '@/hooks/useAccountId';

const POLL = 'x:Poll';

export function PollZoneProvider({ data, objectId, accountId, children }: FormProviderProps) {
  const { t } = useTranslation();
  const requestAccount = useResolvedAccountId(POLL);
  const owner = typeof data.accountId === 'string' && data.accountId ? data.accountId : (accountId ?? requestAccount);
  const resolved = useOwnerTimeZone(data.timeZone, owner, objectId ? (data.effectiveTimeZone ?? null) : undefined);
  return (
    <PollFormContext value={{ pollId: objectId, accountId }}>
      <DateTimeZoneContext value={{ zone: resolved.zone, label: zoneLabel(resolved, t) }}>
        {children}
      </DateTimeZoneContext>
    </PollFormContext>
  );
}
