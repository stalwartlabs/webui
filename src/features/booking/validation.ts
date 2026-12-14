/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { TFunction } from 'i18next';
import { fieldPath, type FieldErrors, type FieldValues } from '@/components/forms/formLogic';
import { listEntries } from '@/features/booking/model';

const ITEM_KEY = 'key';

export function duplicateKeyItems(value: unknown): string[] {
  const owners = new Map<string, string[]>();
  for (const [entry, item] of listEntries(value)) {
    const key = item[ITEM_KEY];
    if (typeof key !== 'string' || key === '') continue;
    const entries = owners.get(key);
    if (entries) entries.push(entry);
    else owners.set(key, [entry]);
  }
  const duplicates: string[] = [];
  for (const entries of owners.values()) if (entries.length > 1) duplicates.push(...entries);
  return duplicates;
}

function addDuplicateKeyErrors(errors: FieldErrors, property: string, value: unknown, message: string) {
  for (const entry of duplicateKeyItems(value)) errors[fieldPath([property, entry, ITEM_KEY])] = message;
}

export function validateBookingPage(data: FieldValues, t: TFunction): FieldErrors {
  const errors: FieldErrors = {};
  addDuplicateKeyErrors(
    errors,
    'locations',
    data.locations,
    t('booking.duplicateLocationKey', 'Two locations use the same name; each location needs a unique name.'),
  );
  addDuplicateKeyErrors(
    errors,
    'reminders',
    data.reminders,
    t('booking.duplicateReminderKey', 'Two reminders use the same name; each reminder needs a unique name.'),
  );
  return errors;
}
