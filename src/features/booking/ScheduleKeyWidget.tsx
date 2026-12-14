/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { useEnclosingSchema, useEnclosingValue, useFormContext, useFormValues } from '@/components/forms/formContext';
import { useJmapObject } from '@/data/objects';
import { useAuthStore } from '@/stores/authStore';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeString, Schema } from '@/types/schema';
import { ownerScheduleNamesQuery } from './scheduleNames';
import { OWN_PROFILE_ID } from './profile/model';
import { pageOwnerId, scheduleKeySource, scheduleNameList, scheduleNamesOrigin, scheduleProfileAccount } from './model';
import { useResolvedAccountId } from '@/hooks/useAccountId';

const BOOKING_PROFILE = 'x:BookingProfile';
const PROFILE_PROPERTIES = ['schedules'];
const SCHEDULE_NAMES = 'scheduleNames';
const PROFILE_STALE_TIME = 5 * 60_000;

function hasProperty(schema: Schema, schemaName: string | null, property: string): boolean {
  return !!schemaName && Object.hasOwn(schema.fields[schemaName]?.properties ?? {}, property);
}

export function ScheduleKeyWidget({ type, value, onChange, readOnly, control }: WidgetProps<FieldTypeString>) {
  const { t } = useTranslation();
  const { schema, accountId: formAccount } = useFormContext();
  const container = useEnclosingSchema();
  const formValues = useFormValues();
  const requestAccount = useResolvedAccountId(BOOKING_PROFILE);
  const delegated = useAuthStore((s) => formAccount !== null && !s.accounts[formAccount]?.hasManagement);
  const selfId = formAccount ?? requestAccount;
  const source = scheduleKeySource({
    enclosing: useEnclosingValue(),
    formValues,
    selfId,
    hasProperty: (property) => hasProperty(schema, container, property),
  });
  const pageOwner = source.kind === 'owner' && source.accountId === pageOwnerId(formValues, selfId);
  const fetched = pageOwner ? scheduleNameList(formValues?.[SCHEDULE_NAMES]) : null;
  const origin = scheduleNamesOrigin(source, pageOwner, fetched !== null, delegated);
  const ownerAccount = source.kind === 'owner' ? source.accountId : '';
  const delegate = useQuery({
    ...ownerScheduleNamesQuery(ownerAccount),
    enabled: origin === 'delegate' && ownerAccount !== '',
  });
  const profileAccount = origin === 'profile' ? scheduleProfileAccount(source) : null;
  const profiles = useJmapObject(BOOKING_PROFILE, profileAccount ? OWN_PROFILE_ID : null, PROFILE_PROPERTIES, {
    staleTime: PROFILE_STALE_TIME,
    accountId: profileAccount ?? undefined,
  });
  const noProfile =
    !readOnly &&
    ((origin === 'profile' && profiles.isSuccess && !profiles.data) ||
      (origin === 'delegate' && (delegate.isError || (delegate.isSuccess && delegate.data === null))));
  const awaitingHost = source.kind === 'awaitingHost';
  const awaitingText = t('booking.scheduleAwaitingHost', 'Available once the host accepts');
  const current = typeof value === 'string' ? value : '';

  const keys =
    (origin === 'local' && source.kind === 'local'
      ? scheduleNameList(source.schedules)
      : origin === 'form'
        ? fetched
        : origin === 'delegate'
          ? delegate.data
          : origin === 'profile'
            ? scheduleNameList(profiles.data?.schedules)
            : null) ?? [];
  const loading = (origin === 'delegate' && delegate.isPending) || (origin === 'profile' && profiles.isPending);
  const options: ComboboxOption[] = keys.map((key) => ({ value: key, label: key }));
  if (current && !keys.includes(current)) {
    options.push({
      value: current,
      label: current,
      description: awaitingHost
        ? awaitingText
        : noProfile
          ? t('booking.scheduleNoProfile', 'The booking profile of this account is not available')
          : !loading && origin !== 'none'
            ? t('booking.scheduleMissing', 'Not a schedule of this profile')
            : undefined,
    });
  }
  const noOwner = source.kind === 'none';

  return (
    <Combobox
      {...control}
      options={options}
      value={current}
      onValueChange={(next) => onChange(next === '' ? null : next)}
      placeholder={
        noOwner
          ? t('booking.scheduleNeedsAccount', 'Choose the account first')
          : awaitingHost
            ? awaitingText
            : noProfile
              ? t('booking.scheduleNoProfile', 'The booking profile of this account is not available')
              : t('booking.scheduleDefault', 'Default schedule')
      }
      searchPlaceholder={t('common.searchPlaceholder', 'Search...')}
      emptyText={t('booking.scheduleNone', 'This profile has no schedules')}
      nullLabel={t('booking.scheduleDefault', 'Default schedule')}
      nullable={type.nullable}
      disabled={readOnly || noOwner || loading}
    />
  );
}
