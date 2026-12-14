/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores/authStore';
import { ListError } from './ListStates';

export function DelegationRefusal({ name }: { name: string }) {
  const { t } = useTranslation();
  const setBookingAccount = useAuthStore((s) => s.setBookingAccount);
  const refuseBookingAccount = useAuthStore((s) => s.refuseBookingAccount);
  const refusedAccount = useAuthStore((s) => s.bookingAccountId);
  useEffect(() => {
    if (refusedAccount) refuseBookingAccount(refusedAccount);
  }, [refusedAccount, refuseBookingAccount]);
  return (
    <ListError
      message={t(
        'booking.delegationRefused',
        '{{name}} does not let you manage its booking pages and bookings: its owner turned off booking delegation, or your access to its calendars no longer allows changes.',
        { name },
      )}
      onRetry={() => setBookingAccount(null)}
      retryLabel={t('booking.useOwnAccount', 'Use my account')}
    />
  );
}
