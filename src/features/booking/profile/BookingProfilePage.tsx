/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { DynamicForm } from '@/components/forms/DynamicForm';
import type { PageProps } from '@/extensions/types';
import { OWN_PROFILE_ID, PROFILE_OBJECT } from './model';
import { useFallbackAccountName } from '@/hooks/useAccountId';

export function BookingProfilePage({ viewName }: PageProps) {
  const { t } = useTranslation();
  const ownAccountName = useFallbackAccountName(PROFILE_OBJECT);

  return (
    <>
      {ownAccountName && (
        <p className="px-1 pt-3 text-sm text-muted-foreground" role="note" data-slot="own-account-note">
          {t(
            'list.ownAccountNote',
            'The selected account does not share these settings with you, so this page shows your own account ({{name}}).',
            { name: ownAccountName },
          )}
        </p>
      )}
      <DynamicForm
        viewName={viewName}
        objectId={OWN_PROFILE_ID}
        missingMessage={t(
          'booking.profileUnavailable',
          'This booking profile is not available. Booking profiles need an account with an email address.',
        )}
      />
    </>
  );
}
