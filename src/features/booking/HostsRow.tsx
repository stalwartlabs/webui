/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { useFormValues } from '@/components/forms/formContext';
import { roundRobinWithoutRotation } from './hosts';

export function RoundRobinHint() {
  const { t } = useTranslation();
  const data = useFormValues();
  if (!data || !roundRobinWithoutRotation(data)) return null;
  return (
    <p data-slot="round-robin-hint" role="note" className="text-xs text-warning">
      {t(
        'booking.roundRobinOneHost',
        'Round robin rotates bookings between hosts: add at least two hosts, or every booking goes to the same person.',
      )}
    </p>
  );
}
