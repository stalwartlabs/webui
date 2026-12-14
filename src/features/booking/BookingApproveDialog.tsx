/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { zoneLabel } from '@/hooks/useOwnerTimeZone';
import { browserTimeZone } from '@/lib/zonedTime';
import type { ItemActionDialogProps } from '@/extensions/types';
import { BookingActionDialog } from './BookingActionDialog';
import { parseBooking, type BookingAction } from './model';

export function BookingApproveDialog({ row, onClose }: ItemActionDialogProps) {
  const { t } = useTranslation();
  const [action] = useState<BookingAction | null>(() => {
    const booking = parseBooking({ ...row });
    return booking ? { kind: 'approve', booking } : null;
  });
  const timeZone = browserTimeZone();
  return (
    <BookingActionDialog
      action={action}
      timeZone={timeZone}
      zoneText={zoneLabel({ zone: timeZone, source: 'browser' }, t)}
      onClose={onClose}
    />
  );
}
